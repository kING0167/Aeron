<?php

namespace App\Modules\POS\Actions;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Customers\Actions\FindOrCreateCustomerAction;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderItem;
use App\Modules\Orders\Models\OrderStatusHistory;
use App\Modules\Orders\Models\Payment;
use App\Modules\POS\Models\PosShift;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CreatePosSaleAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly FindOrCreateCustomerAction $findOrCreateCustomer,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array{variant_id: int, quantity: int}>  $items
     * @param  list<array{method: string, amount: float, reference_number?: string|null}>  $payments
     */
    public function execute(
        array $items,
        array $payments,
        ?string $discountType = null,
        ?float $discountValue = null,
        ?string $customerName = null,
        ?string $customerPhone = null,
        ?string $notes = null,
        ?int $userId = null,
        ?int $locationId = null,
    ): Order {
        $uid = $userId ?? (int) auth()->id();
        $locId = $locationId ?? Location::defaultId();

        $shift = PosShift::query()
            ->where('user_id', $uid)
            ->where('location_id', $locId)
            ->whereNull('closed_at')
            ->first();

        if (! $shift) {
            throw ValidationException::withMessages([
                'shift' => ['Please open a POS shift before recording in-store sales.'],
            ]);
        }

        return DB::transaction(function () use (
            $items,
            $payments,
            $discountType,
            $discountValue,
            $customerName,
            $customerPhone,
            $notes,
            $uid,
            $locId,
            $shift
        ): Order {
            $subtotal = 0.0;
            $preparedItems = [];

            foreach ($items as $entry) {
                $variant = ProductVariant::query()->with('product')->findOrFail($entry['variant_id']);
                $qty = (int) $entry['quantity'];
                $unitPrice = (float) $variant->price;
                $unitCost = (float) $variant->cost_price;
                $lineTotal = round($unitPrice * $qty, 2);
                $subtotal += $lineTotal;

                $preparedItems[] = [
                    'variant' => $variant,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'unit_cost' => $unitCost,
                    'line_total' => $lineTotal,
                ];
            }

            $subtotal = round($subtotal, 2);
            $discountAmount = 0.0;
            if ($discountType === 'fixed' && $discountValue !== null && $discountValue > 0) {
                $discountAmount = min($subtotal, round($discountValue, 2));
            } elseif ($discountType === 'percent' && $discountValue !== null && $discountValue > 0) {
                $pct = min(100.0, max(0.0, $discountValue));
                $discountAmount = round($subtotal * ($pct / 100.0), 2);
            }

            $total = round(max(0.0, $subtotal - $discountAmount), 2);
            $paidSum = round(array_sum(array_map(fn (array $p) => (float) $p['amount'], $payments)), 2);

            if ($paidSum + 0.001 < $total) {
                throw ValidationException::withMessages([
                    'payments' => ["Total payment ({$paidSum}) is less than order total ({$total})."],
                ]);
            }

            $customer = null;
            if ($customerPhone && trim($customerPhone) !== '') {
                $customer = $this->findOrCreateCustomer->execute(
                    phone: $customerPhone,
                    name: $customerName ?: 'Walk-in Customer',
                );
            }

            $order = Order::query()->create([
                'order_number' => 'POS-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                'tracking_token' => Str::random(32),
                'channel' => 'pos',
                'location_id' => $locId,
                'customer_id' => $customer?->id,
                'customer_name' => $customer?->name ?? ($customerName ?: 'Walk-in Customer'),
                'customer_phone' => $customer?->phone,
                'status' => OrderStatus::COMPLETED->value,
                'payment_status' => PaymentStatus::PAID->value,
                'subtotal' => $subtotal,
                'discount' => $discountAmount,
                'discount_type' => $discountType,
                'discount_value' => $discountValue,
                'delivery_fee' => 0,
                'total' => $total,
                'id_verified_at' => now(),
                'pos_shift_id' => $shift->id,
                'created_by' => $uid,
                'notes' => $notes,
            ]);

            foreach ($preparedItems as $item) {
                /** @var ProductVariant $variant */
                $variant = $item['variant'];

                OrderItem::query()->create([
                    'order_id' => $order->id,
                    'variant_id' => $variant->id,
                    'product_name_snapshot' => $variant->product->name,
                    'flavor_snapshot' => $variant->flavor,
                    'sku_snapshot' => $variant->sku,
                    'unit_price' => $item['unit_price'],
                    'unit_cost' => $item['unit_cost'],
                    'quantity' => $item['quantity'],
                    'line_total' => $item['line_total'],
                ]);

                $this->recordStockMovement->execute(
                    variantId: $variant->id,
                    type: StockMovementType::SALE_POS,
                    quantity: -$item['quantity'],
                    locationId: $locId,
                    unitCost: $item['unit_cost'],
                    referenceType: Order::class,
                    referenceId: $order->id,
                    reason: "POS Sale {$order->order_number}",
                    userId: $uid,
                    checkAvailable: true,
                );
            }

            // Record payments (if cash overpaid for change, store tendered amount or net cash amount?
            // Store net applied cash amount in `amount` and tendered in notes so EOD expected cash stays exact!)
            $remaining = $total;
            foreach ($payments as $p) {
                $tendered = round((float) $p['amount'], 2);
                $applied = min($tendered, $remaining);
                $change = round(max(0.0, $tendered - $applied), 2);
                $remaining = round(max(0.0, $remaining - $applied), 2);

                Payment::query()->create([
                    'order_id' => $order->id,
                    'method' => $p['method'],
                    'amount' => $applied,
                    'reference_number' => $p['reference_number'] ?? null,
                    'status' => PaymentStatus::PAID->value,
                    'verified_by' => $uid,
                    'verified_at' => now(),
                    'notes' => $change > 0 ? "Tendered: {$tendered}, Change: {$change}" : null,
                ]);
            }

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => null,
                'to_status' => OrderStatus::COMPLETED->value,
                'note' => 'POS sale completed',
                'changed_by' => $uid,
                'created_at' => now(),
            ]);

            $this->auditLogger->log('pos.sale.created', Order::class, $order->id, [
                'order_number' => $order->order_number,
                'total' => $order->total,
                'discount' => $order->discount,
            ], $uid);

            return $order->load(['items', 'payments', 'customer']);
        });
    }
}

<?php

namespace App\Modules\Orders\Actions;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\DeviceReturn;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderItem;
use App\Modules\Orders\Models\ReturnItem;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProcessDeviceReturnAction
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array{order_item_id: int, quantity: int, disposition: string}>  $items
     */
    public function execute(
        Order $order,
        string $reason,
        array $items,
        bool $issueReplacement = true,
        ?int $userId = null,
    ): DeviceReturn {
        if (! in_array($order->status, [OrderStatus::DELIVERED->value, OrderStatus::COMPLETED->value], true)) {
            throw ValidationException::withMessages([
                'order' => ['Returns can only be processed for delivered or completed orders.'],
            ]);
        }

        $windowDays = $this->settings->getInt('return_window_days', 7);
        if ($windowDays > 0 && $order->created_at->diffInDays(now()) > $windowDays) {
            throw ValidationException::withMessages([
                'order' => ["Order exceeds the {$windowDays}-day defective device return window."],
            ]);
        }

        return DB::transaction(function () use ($order, $reason, $items, $issueReplacement, $userId): DeviceReturn {
            $order->load('items.variant.product');
            $orderItemsById = $order->items->keyBy('id');

            $deviceReturn = DeviceReturn::query()->create([
                'return_number' => 'RET-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                'order_id' => $order->id,
                'reason' => $reason,
                'processed_by' => $userId ?? auth()->id(),
            ]);

            $replacementOrder = null;
            if ($issueReplacement) {
                $replacementOrder = Order::query()->create([
                    'order_number' => 'REP-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                    'tracking_token' => Str::random(32),
                    'channel' => $order->channel,
                    'location_id' => $order->location_id,
                    'customer_id' => $order->customer_id,
                    'replaces_order_id' => $order->id,
                    'customer_name' => $order->customer_name,
                    'customer_phone' => $order->customer_phone,
                    'delivery_address' => $order->delivery_address,
                    'status' => OrderStatus::COMPLETED->value,
                    'payment_status' => PaymentStatus::PAID->value,
                    'subtotal' => 0,
                    'discount' => 0,
                    'delivery_fee' => 0,
                    'total' => 0,
                    'id_verified_at' => now(),
                    'created_by' => $userId ?? auth()->id(),
                    'notes' => "Warranty replacement for {$order->order_number} ({$deviceReturn->return_number})",
                ]);

                $deviceReturn->replacement_order_id = $replacementOrder->id;
                $deviceReturn->save();
            }

            foreach ($items as $entry) {
                /** @var OrderItem|null $orderItem */
                $orderItem = $orderItemsById->get((int) $entry['order_item_id']);
                if (! $orderItem) {
                    throw ValidationException::withMessages([
                        'items' => ['Returned item does not belong to this order.'],
                    ]);
                }

                $qty = (int) $entry['quantity'];
                if ($qty <= 0 || $qty > $orderItem->quantity) {
                    throw ValidationException::withMessages([
                        'items' => ["Invalid return quantity for {$orderItem->product_name_snapshot}."],
                    ]);
                }

                $disposition = $entry['disposition']; // restock | damaged

                ReturnItem::query()->create([
                    'return_id' => $deviceReturn->id,
                    'order_item_id' => $orderItem->id,
                    'variant_id' => $orderItem->variant_id,
                    'quantity' => $qty,
                    'disposition' => $disposition,
                ]);

                if ($disposition === 'restock') {
                    $this->recordStockMovement->execute(
                        variantId: $orderItem->variant_id,
                        type: StockMovementType::RETURN_RESTOCK,
                        quantity: $qty,
                        locationId: $order->location_id,
                        unitCost: (float) $orderItem->unit_cost,
                        referenceType: DeviceReturn::class,
                        referenceId: $deviceReturn->id,
                        reason: "Return {$deviceReturn->return_number} restocked: {$reason}",
                        userId: $userId,
                        checkAvailable: false,
                    );
                } else {
                    $this->recordStockMovement->execute(
                        variantId: $orderItem->variant_id,
                        type: StockMovementType::RETURN_DAMAGED,
                        quantity: 0,
                        locationId: $order->location_id,
                        unitCost: (float) $orderItem->unit_cost,
                        referenceType: DeviceReturn::class,
                        referenceId: $deviceReturn->id,
                        reason: "Return {$deviceReturn->return_number} written off as damaged (qty: {$qty}): {$reason}",
                        userId: $userId,
                        checkAvailable: false,
                    );
                }

                if ($replacementOrder) {
                    /** @var ProductVariant $variant */
                    $variant = ProductVariant::query()->with('product')->findOrFail($orderItem->variant_id);

                    OrderItem::query()->create([
                        'order_id' => $replacementOrder->id,
                        'variant_id' => $variant->id,
                        'product_name_snapshot' => $variant->product->name,
                        'flavor_snapshot' => $variant->flavor,
                        'sku_snapshot' => $variant->sku,
                        'unit_price' => 0,
                        'unit_cost' => $variant->cost_price,
                        'quantity' => $qty,
                        'line_total' => 0,
                    ]);

                    $this->recordStockMovement->execute(
                        variantId: $variant->id,
                        type: $order->channel === 'online' ? StockMovementType::SALE_ONLINE : StockMovementType::SALE_POS,
                        quantity: -$qty,
                        locationId: $order->location_id,
                        unitCost: (float) $variant->cost_price,
                        referenceType: Order::class,
                        referenceId: $replacementOrder->id,
                        reason: "Replacement {$replacementOrder->order_number} for {$order->order_number}",
                        userId: $userId,
                        checkAvailable: true,
                    );
                }
            }

            $this->auditLogger->log('orders.return_processed', DeviceReturn::class, $deviceReturn->id, [
                'return_number' => $deviceReturn->return_number,
                'order_number' => $order->order_number,
                'replacement_order_id' => $replacementOrder?->id,
            ], $userId);

            return $deviceReturn->load(['items.variant.product', 'replacementOrder.items']);
        });
    }
}

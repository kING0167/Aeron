<?php

namespace App\Modules\Purchasing\Actions;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Purchasing\Models\Purchase;
use App\Modules\Purchasing\Models\PurchaseItem;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ReceivePurchaseAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array{variant_id: int, quantity: int, unit_cost: float}>  $items
     */
    public function execute(
        int $supplierId,
        array $items,
        ?string $notes = null,
        ?int $locationId = null,
        ?int $userId = null,
    ): Purchase {
        $locId = $locationId ?? Location::defaultId();

        return DB::transaction(function () use ($supplierId, $items, $notes, $locId, $userId): Purchase {
            $purchase = Purchase::query()->create([
                'reference_number' => 'PO-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                'supplier_id' => $supplierId,
                'location_id' => $locId,
                'total_cost' => 0,
                'notes' => $notes,
                'received_by' => $userId ?? auth()->id(),
                'received_at' => now(),
            ]);

            $totalCost = 0.0;

            foreach ($items as $item) {
                $variant = ProductVariant::query()->findOrFail($item['variant_id']);
                $qty = (int) $item['quantity'];
                $unitCost = round((float) $item['unit_cost'], 2);
                $lineTotal = round($qty * $unitCost, 2);
                $totalCost += $lineTotal;

                PurchaseItem::query()->create([
                    'purchase_id' => $purchase->id,
                    'variant_id' => $variant->id,
                    'quantity' => $qty,
                    'unit_cost' => $unitCost,
                    'line_total' => $lineTotal,
                ]);

                $variant->cost_price = $unitCost;
                $variant->save();

                $this->recordStockMovement->execute(
                    variantId: $variant->id,
                    type: StockMovementType::PURCHASE,
                    quantity: $qty,
                    locationId: $locId,
                    unitCost: $unitCost,
                    referenceType: Purchase::class,
                    referenceId: $purchase->id,
                    reason: "Purchase {$purchase->reference_number}",
                    userId: $userId,
                );
            }

            $purchase->total_cost = round($totalCost, 2);
            $purchase->save();

            $this->auditLogger->log('purchasing.received', Purchase::class, $purchase->id, [
                'reference_number' => $purchase->reference_number,
                'supplier_id' => $supplierId,
                'total_cost' => $purchase->total_cost,
                'items_count' => count($items),
            ], $userId);

            return $purchase->load(['supplier', 'items.variant.product', 'receiver:id,name']);
        });
    }
}

<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Stocktake;
use App\Modules\Inventory\Models\StocktakeItem;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CreateStocktakeAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array{variant_id: int, counted_quantity: int}>  $counts
     */
    public function execute(
        array $counts,
        ?string $notes = null,
        ?int $locationId = null,
        ?int $userId = null,
    ): Stocktake {
        $locId = $locationId ?? Location::defaultId();

        return DB::transaction(function () use ($counts, $notes, $locId, $userId): Stocktake {
            $stocktake = Stocktake::query()->create([
                'reference_number' => 'ST-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                'location_id' => $locId,
                'status' => 'completed',
                'notes' => $notes,
                'user_id' => $userId ?? auth()->id(),
                'completed_at' => now(),
            ]);

            foreach ($counts as $entry) {
                $variantId = (int) $entry['variant_id'];
                $counted = (int) $entry['counted_quantity'];

                $inventory = $this->recordStockMovement->lockOrCreateInventory($variantId, $locId);
                $systemQty = (int) $inventory->on_hand;
                $discrepancy = $counted - $systemQty;

                StocktakeItem::query()->create([
                    'stocktake_id' => $stocktake->id,
                    'variant_id' => $variantId,
                    'system_quantity' => $systemQty,
                    'counted_quantity' => $counted,
                    'discrepancy' => $discrepancy,
                ]);

                if ($discrepancy !== 0) {
                    $this->recordStockMovement->execute(
                        variantId: $variantId,
                        type: StockMovementType::STOCKTAKE,
                        quantity: $discrepancy,
                        locationId: $locId,
                        referenceType: Stocktake::class,
                        referenceId: $stocktake->id,
                        reason: "Stocktake {$stocktake->reference_number} (system: {$systemQty}, counted: {$counted})",
                        userId: $userId,
                        checkAvailable: false,
                    );
                }
            }

            $this->auditLogger->log('inventory.stocktake', Stocktake::class, $stocktake->id, [
                'reference_number' => $stocktake->reference_number,
                'items_counted' => count($counts),
            ], $userId);

            return $stocktake->load(['items.variant.product', 'user:id,name']);
        });
    }
}

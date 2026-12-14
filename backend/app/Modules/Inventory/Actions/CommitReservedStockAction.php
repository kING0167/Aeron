<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Notifications\Services\AdminNotificationService;
use App\Modules\Settings\Models\Location;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CommitReservedStockAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
    ) {}

    public function execute(
        int $variantId,
        int $quantity,
        ?int $locationId = null,
        ?float $unitCost = null,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $reason = null,
        ?int $userId = null,
    ): StockMovement {
        $locId = $locationId ?? Location::defaultId();

        $movement = DB::transaction(function () use (
            $variantId,
            $locId,
            $quantity,
            $unitCost,
            $referenceType,
            $referenceId,
            $reason,
            $userId
        ): StockMovement {
            $inventory = $this->recordStockMovement->lockOrCreateInventory($variantId, $locId);

            if ($inventory->on_hand < $quantity) {
                throw ValidationException::withMessages([
                    'items' => ["Insufficient on-hand stock to commit variant #{$variantId}."],
                ]);
            }

            $inventory->reserved = max(0, $inventory->reserved - $quantity);
            $inventory->on_hand -= $quantity;
            $inventory->save();

            return StockMovement::query()->create([
                'variant_id' => $variantId,
                'location_id' => $locId,
                'type' => StockMovementType::SALE_ONLINE->value,
                'quantity' => -$quantity,
                'balance_after' => $inventory->on_hand,
                'unit_cost' => $unitCost,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'reason' => $reason ?? 'Online order confirmed',
                'user_id' => $userId ?? auth()->id(),
                'created_at' => now(),
            ]);
        });

        app(AdminNotificationService::class)->notifyLowStockIfNeeded($variantId, $locId);

        return $movement;
    }
}

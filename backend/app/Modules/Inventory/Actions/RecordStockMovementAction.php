<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Notifications\Services\AdminNotificationService;
use App\Modules\Settings\Models\Location;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RecordStockMovementAction
{
    public function execute(
        int $variantId,
        StockMovementType $type,
        int $quantity,
        ?int $locationId = null,
        ?float $unitCost = null,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $reason = null,
        ?int $userId = null,
        bool $checkAvailable = true,
    ): StockMovement {
        if ($quantity === 0 && $type !== StockMovementType::RETURN_DAMAGED) {
            throw ValidationException::withMessages([
                'quantity' => ['Stock movement quantity cannot be zero.'],
            ]);
        }

        $locId = $locationId ?? Location::defaultId();

        $movement = DB::transaction(function () use (
            $variantId,
            $locId,
            $type,
            $quantity,
            $unitCost,
            $referenceType,
            $referenceId,
            $reason,
            $userId,
            $checkAvailable
        ): StockMovement {
            $inventory = $this->lockOrCreateInventory($variantId, $locId);

            if ($quantity < 0) {
                $absQty = abs($quantity);
                if ($checkAvailable && $inventory->available < $absQty) {
                    throw ValidationException::withMessages([
                        'quantity' => ["Insufficient available stock. Available: {$inventory->available}, requested: {$absQty}."],
                    ]);
                }
                if ($inventory->on_hand + $quantity < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => ["Stock cannot go negative. Current on-hand: {$inventory->on_hand}."],
                    ]);
                }
            }

            $inventory->on_hand += $quantity;
            $inventory->save();

            return StockMovement::query()->create([
                'variant_id' => $variantId,
                'location_id' => $locId,
                'type' => $type->value,
                'quantity' => $quantity,
                'balance_after' => $inventory->on_hand,
                'unit_cost' => $unitCost,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'reason' => $reason,
                'user_id' => $userId ?? auth()->id(),
                'created_at' => now(),
            ]);
        });

        if ($quantity < 0) {
            app(AdminNotificationService::class)->notifyLowStockIfNeeded($variantId, $locId);
        }

        return $movement;
    }

    public function lockOrCreateInventory(int $variantId, int $locationId): Inventory
    {
        $inventory = Inventory::query()
            ->where('variant_id', $variantId)
            ->where('location_id', $locationId)
            ->lockForUpdate()
            ->first();

        if (! $inventory) {
            Inventory::query()->firstOrCreate(
                ['variant_id' => $variantId, 'location_id' => $locationId],
                ['on_hand' => 0, 'reserved' => 0],
            );

            $inventory = Inventory::query()
                ->where('variant_id', $variantId)
                ->where('location_id', $locationId)
                ->lockForUpdate()
                ->firstOrFail();
        }

        return $inventory;
    }
}

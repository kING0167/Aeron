<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\Inventory;
use App\Modules\Settings\Models\Location;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReserveStockAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
    ) {}

    public function execute(int $variantId, int $quantity, ?int $locationId = null): Inventory
    {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Reservation quantity must be positive.'],
            ]);
        }

        $locId = $locationId ?? Location::defaultId();

        return DB::transaction(function () use ($variantId, $locId, $quantity): Inventory {
            $inventory = $this->recordStockMovement->lockOrCreateInventory($variantId, $locId);

            if ($inventory->available < $quantity) {
                throw ValidationException::withMessages([
                    'items' => ["Insufficient available stock for variant #{$variantId}. Available: {$inventory->available}."],
                ]);
            }

            $inventory->reserved += $quantity;
            $inventory->save();

            return $inventory;
        });
    }
}

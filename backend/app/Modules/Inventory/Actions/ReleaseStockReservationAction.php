<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\Inventory;
use App\Modules\Settings\Models\Location;
use Illuminate\Support\Facades\DB;

class ReleaseStockReservationAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
    ) {}

    public function execute(int $variantId, int $quantity, ?int $locationId = null): Inventory
    {
        $locId = $locationId ?? Location::defaultId();

        return DB::transaction(function () use ($variantId, $locId, $quantity): Inventory {
            $inventory = $this->recordStockMovement->lockOrCreateInventory($variantId, $locId);
            $inventory->reserved = max(0, $inventory->reserved - $quantity);
            $inventory->save();

            return $inventory;
        });
    }
}

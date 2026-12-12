<?php

namespace App\Modules\Inventory\Enums;

enum StockMovementType: string
{
    case PURCHASE = 'purchase';
    case SALE_ONLINE = 'sale_online';
    case SALE_POS = 'sale_pos';
    case RETURN_RESTOCK = 'return_restock';
    case RETURN_DAMAGED = 'return_damaged';
    case ADJUSTMENT = 'adjustment';
    case STOCKTAKE = 'stocktake';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}

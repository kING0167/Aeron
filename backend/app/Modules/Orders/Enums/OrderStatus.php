<?php

namespace App\Modules\Orders\Enums;

enum OrderStatus: string
{
    case PLACED = 'placed';
    case CONFIRMED = 'confirmed';
    case OUT_FOR_DELIVERY = 'out_for_delivery';
    case READY_FOR_PICKUP = 'ready_for_pickup';
    case DELIVERED = 'delivered';
    case FAILED_DELIVERY = 'failed_delivery';
    case CANCELLED = 'cancelled';
    case COMPLETED = 'completed';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}

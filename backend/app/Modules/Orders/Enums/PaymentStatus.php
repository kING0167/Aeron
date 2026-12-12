<?php

namespace App\Modules\Orders\Enums;

enum PaymentStatus: string
{
    case UNPAID = 'unpaid';
    case FOR_VERIFICATION = 'for_verification';
    case PAID = 'paid';
    case REJECTED = 'rejected';
    case REFUNDED = 'refunded';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}

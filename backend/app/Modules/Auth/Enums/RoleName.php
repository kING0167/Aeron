<?php

namespace App\Modules\Auth\Enums;

enum RoleName: string
{
    case OWNER = 'owner';
    case CASHIER = 'cashier';
    case STAFF = 'staff';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}

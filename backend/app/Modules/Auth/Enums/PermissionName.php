<?php

namespace App\Modules\Auth\Enums;

enum PermissionName: string
{
    case CATALOG_VIEW = 'catalog.view';
    case CATALOG_MANAGE = 'catalog.manage';

    case INVENTORY_VIEW = 'inventory.view';
    case INVENTORY_ADJUST = 'inventory.adjust';
    case INVENTORY_STOCKTAKE = 'inventory.stocktake';

    case PURCHASING_VIEW = 'purchasing.view';
    case PURCHASING_MANAGE = 'purchasing.manage';

    case ORDERS_VIEW = 'orders.view';
    case ORDERS_PROCESS = 'orders.process';
    case ORDERS_RETURNS = 'orders.returns';

    case POS_SELL = 'pos.sell';
    case POS_SHIFTS = 'pos.shifts';

    case CUSTOMERS_VIEW = 'customers.view';
    case CUSTOMERS_MANAGE = 'customers.manage';

    case REPORTS_VIEW = 'reports.view';
    case SETTINGS_MANAGE = 'settings.manage';
    case NOTIFICATIONS_MANAGE = 'notifications.manage';

    case AI_USE = 'ai.use';
    case AI_APPROVE = 'ai.approve';

    case AUDIT_VIEW = 'audit.view';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}

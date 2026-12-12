<?php

namespace Database\Seeders;

use App\Modules\Auth\Enums\PermissionName;
use App\Modules\Auth\Enums\RoleName;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleAndPermissionSeeder extends Seeder
{
    public function run(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        foreach (PermissionName::values() as $permission) {
            Permission::findOrCreate($permission, 'web');
        }

        $owner = Role::findOrCreate(RoleName::OWNER->value, 'web');
        $owner->syncPermissions(PermissionName::values());

        $cashier = Role::findOrCreate(RoleName::CASHIER->value, 'web');
        $cashier->syncPermissions([
            PermissionName::CATALOG_VIEW->value,
            PermissionName::INVENTORY_VIEW->value,
            PermissionName::POS_SELL->value,
            PermissionName::POS_SHIFTS->value,
            PermissionName::CUSTOMERS_VIEW->value,
        ]);

        $staff = Role::findOrCreate(RoleName::STAFF->value, 'web');
        $staff->syncPermissions([
            PermissionName::CATALOG_VIEW->value,
            PermissionName::INVENTORY_VIEW->value,
            PermissionName::PURCHASING_VIEW->value,
            PermissionName::PURCHASING_MANAGE->value,
            PermissionName::ORDERS_VIEW->value,
            PermissionName::ORDERS_PROCESS->value,
            PermissionName::CUSTOMERS_VIEW->value,
        ]);
    }
}

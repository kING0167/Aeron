<?php

namespace Database\Seeders;

use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Models\Setting;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Database\Seeder;

class CoreSettingsSeeder extends Seeder
{
    public function run(): void
    {
        Location::query()->firstOrCreate(
            ['code' => 'MAIN'],
            [
                'name' => 'Main Store',
                'address' => 'Main City Store',
                'is_default' => true,
                'is_active' => true,
            ],
        );

        foreach (SettingsService::defaults() as $key => $meta) {
            Setting::query()->firstOrCreate(
                ['key' => $key],
                [
                    'value' => (string) $meta['value'],
                    'type' => $meta['type'],
                    'group' => $meta['group'],
                    'is_public' => $meta['is_public'],
                ],
            );
        }
    }
}

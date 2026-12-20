<?php

namespace App\Modules\Settings\Services;

use App\Modules\Settings\Models\Setting;

class SettingsService
{
    /**
     * @return array<string, array{value: mixed, type: string, group: string, is_public: bool}>
     */
    public static function defaults(): array
    {
        return [
            'store_name' => ['value' => 'AERON', 'type' => 'string', 'group' => 'store', 'is_public' => true],
            'storefront_url' => ['value' => rtrim((string) env('FRONTEND_STOREFRONT_URL', 'http://localhost:4200'), '/'), 'type' => 'string', 'group' => 'store', 'is_public' => true],
            'store_phone' => ['value' => '09170000000', 'type' => 'string', 'group' => 'store', 'is_public' => true],
            'store_address' => ['value' => 'Baguio City Store', 'type' => 'string', 'group' => 'store', 'is_public' => true],
            'owner_sms_phone' => ['value' => '09170000000', 'type' => 'string', 'group' => 'notifications', 'is_public' => false],
            'owner_new_order_sms_enabled' => ['value' => '0', 'type' => 'boolean', 'group' => 'notifications', 'is_public' => false],
            'delivery_fee' => ['value' => '60.00', 'type' => 'decimal', 'group' => 'delivery', 'is_public' => true],
            'free_delivery_threshold' => ['value' => '1500.00', 'type' => 'decimal', 'group' => 'delivery', 'is_public' => true],
            'enable_delivery' => ['value' => '1', 'type' => 'boolean', 'group' => 'delivery', 'is_public' => true],
            'enable_meetup' => ['value' => '1', 'type' => 'boolean', 'group' => 'delivery', 'is_public' => true],
            'enable_stall_dropoff' => ['value' => '1', 'type' => 'boolean', 'group' => 'delivery', 'is_public' => true],
            'pickup_stall_name' => ['value' => 'Dropline Stall #10 Mabini Shopping Center', 'type' => 'string', 'group' => 'delivery', 'is_public' => true],
            'pickup_stall_location' => ['value' => 'Olympian Lifestyle Center, 5 Upper Mabini St, Baguio, 2600 Benguet', 'type' => 'string', 'group' => 'delivery', 'is_public' => true],
            'pickup_stall_lat' => ['value' => '16.41409', 'type' => 'decimal', 'group' => 'delivery', 'is_public' => true],
            'pickup_stall_lng' => ['value' => '120.59646', 'type' => 'decimal', 'group' => 'delivery', 'is_public' => true],
            'pickup_stall_image' => ['value' => '/stall/dropline-stall-10.jpg', 'type' => 'string', 'group' => 'delivery', 'is_public' => true],
            'min_order_amount' => ['value' => '300.00', 'type' => 'decimal', 'group' => 'orders', 'is_public' => true],
            'max_qty_per_item' => ['value' => '10', 'type' => 'integer', 'group' => 'orders', 'is_public' => true],
            'operating_hours' => ['value' => '10:00 AM - 9:00 PM Daily', 'type' => 'string', 'group' => 'store', 'is_public' => true],
            'return_window_days' => ['value' => '7', 'type' => 'integer', 'group' => 'orders', 'is_public' => true],
            'default_low_stock_threshold' => ['value' => '5', 'type' => 'integer', 'group' => 'inventory', 'is_public' => false],
            'gcash_qr_url' => ['value' => '/storage/payment-qr/gcash-qr.jpg', 'type' => 'string', 'group' => 'payments', 'is_public' => true],
            'bank_qr_url' => ['value' => '/storage/payment-qr/bank-qr.jpg', 'type' => 'string', 'group' => 'payments', 'is_public' => true],
            'ollama_model' => ['value' => 'llama3.1:8b', 'type' => 'string', 'group' => 'ai', 'is_public' => false],
        ];
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $setting = Setting::query()->where('key', $key)->first();
        if ($setting) {
            return $setting->typedValue();
        }

        $defaults = self::defaults();
        if (isset($defaults[$key])) {
            $tmp = new Setting($defaults[$key]);

            return $tmp->typedValue();
        }

        return $default;
    }

    public function getDecimal(string $key, float $default = 0.0): float
    {
        return (float) $this->get($key, $default);
    }

    public function getInt(string $key, int $default = 0): int
    {
        return (int) $this->get($key, $default);
    }

    public function getString(string $key, string $default = ''): string
    {
        return (string) $this->get($key, $default);
    }

    public function getBool(string $key, bool $default = false): bool
    {
        return filter_var($this->get($key, $default), FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * @return array<string, mixed>
     */
    public function all(bool $publicOnly = false): array
    {
        $result = [];
        foreach (self::defaults() as $key => $meta) {
            if ($publicOnly && ! $meta['is_public']) {
                continue;
            }
            $tmp = new Setting($meta);
            $result[$key] = $tmp->typedValue();
        }

        $query = Setting::query();
        if ($publicOnly) {
            $query->where('is_public', true);
        }

        foreach ($query->get() as $setting) {
            $result[$setting->key] = $setting->typedValue();
        }

        return $result;
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function updateMany(array $values): array
    {
        $defaults = self::defaults();

        foreach ($values as $key => $value) {
            if (! array_key_exists($key, $defaults)) {
                continue;
            }

            $meta = $defaults[$key];
            if ($meta['type'] === 'boolean') {
                $storedValue = filter_var($value, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
            } elseif (is_array($value)) {
                $storedValue = json_encode($value);
            } else {
                $storedValue = (string) $value;
            }

            Setting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'value' => $storedValue,
                    'type' => $meta['type'],
                    'group' => $meta['group'],
                    'is_public' => $meta['is_public'],
                ],
            );
        }

        return $this->all();
    }
}

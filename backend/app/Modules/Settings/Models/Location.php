<?php

namespace App\Modules\Settings\Models;

use Illuminate\Database\Eloquent\Model;

class Location extends Model
{
    protected $fillable = [
        'name',
        'code',
        'address',
        'is_default',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public static function defaultId(): int
    {
        $location = static::query()->where('is_default', true)->first()
            ?? static::query()->first();

        if (! $location) {
            $location = static::query()->create([
                'name' => 'Main Store',
                'code' => 'MAIN',
                'is_default' => true,
                'is_active' => true,
            ]);
        }

        return (int) $location->id;
    }
}

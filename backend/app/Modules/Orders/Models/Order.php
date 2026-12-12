<?php

namespace App\Modules\Orders\Models;

use App\Models\User;
use App\Modules\Customers\Models\Customer;
use App\Modules\POS\Models\PosShift;
use App\Modules\Settings\Models\Location;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $fillable = [
        'order_number',
        'tracking_token',
        'channel',
        'fulfillment_type',
        'location_id',
        'customer_id',
        'replaces_order_id',
        'customer_name',
        'customer_phone',
        'birthdate_declared',
        'delivery_address',
        'latitude',
        'longitude',
        'status',
        'payment_status',
        'subtotal',
        'discount',
        'discount_type',
        'discount_value',
        'delivery_fee',
        'total',
        'id_verified_at',
        'pos_shift_id',
        'created_by',
        'notes',
        'cancellation_reason',
    ];

    protected function casts(): array
    {
        return [
            'birthdate_declared' => 'date',
            'latitude' => 'float',
            'longitude' => 'float',
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'discount_value' => 'decimal:2',
            'delivery_fee' => 'decimal:2',
            'total' => 'decimal:2',
            'id_verified_at' => 'datetime',
        ];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function replacedOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'replaces_order_id');
    }

    public function posShift(): BelongsTo
    {
        return $this->belongsTo(PosShift::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(OrderStatusHistory::class)->orderBy('id');
    }

    public function returns(): HasMany
    {
        return $this->hasMany(DeviceReturn::class);
    }

    public function deliveryLocations(): HasMany
    {
        return $this->hasMany(DeliveryLocation::class)->orderByDesc('recorded_at');
    }
}

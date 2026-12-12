<?php

namespace App\Modules\Expenses\Models;

use App\Models\User;
use App\Modules\Settings\Models\Location;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Expense extends Model
{
    public const CATEGORIES = [
        'delivery',
        'supplier_shipping',
        'packaging',
        'rent',
        'utilities',
        'marketing',
        'salary',
        'other',
    ];

    protected $fillable = [
        'location_id',
        'category',
        'description',
        'amount',
        'payment_method',
        'expense_date',
        'reference_number',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'expense_date' => 'date:Y-m-d',
        ];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

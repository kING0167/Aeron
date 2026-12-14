<?php

namespace App\Modules\Orders\Models;

use App\Models\User;
use App\Services\PublicUploadStorage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = [
        'order_id',
        'method',
        'amount',
        'reference_number',
        'proof_image_path',
        'status',
        'verified_by',
        'verified_at',
        'notes',
    ];

    protected $appends = ['proof_image_url'];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'verified_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function getProofImageUrlAttribute(): ?string
    {
        return PublicUploadStorage::url($this->proof_image_path);
    }
}

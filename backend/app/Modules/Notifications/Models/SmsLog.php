<?php

namespace App\Modules\Notifications\Models;

use Illuminate\Database\Eloquent\Model;

class SmsLog extends Model
{
    protected $fillable = [
        'recipient_phone',
        'trigger_type',
        'message',
        'provider',
        'status',
        'provider_response',
        'reference_type',
        'reference_id',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'provider_response' => 'array',
            'sent_at' => 'datetime',
        ];
    }
}

<?php

namespace App\Modules\Notifications\Jobs;

use App\Modules\Notifications\Models\SmsLog;
use App\Modules\Notifications\Services\SemaphoreClient;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SendSmsJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public readonly int $smsLogId) {}

    public function handle(SemaphoreClient $client): void
    {
        $log = SmsLog::query()->find($this->smsLogId);
        if (! $log || in_array($log->status, ['sent', 'simulated'], true)) {
            return;
        }

        $result = $client->send($log->recipient_phone, $log->message);

        $log->update([
            'status' => $result['status'],
            'provider_response' => $result['response'],
            'sent_at' => in_array($result['status'], ['sent', 'simulated'], true) ? now() : null,
        ]);
    }
}

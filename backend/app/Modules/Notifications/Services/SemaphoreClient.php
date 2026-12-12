<?php

namespace App\Modules\Notifications\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SemaphoreClient
{
    /**
     * @return array{status: string, response: array<string, mixed>}
     */
    public function send(string $phone, string $message): array
    {
        $apiKey = (string) config('services.semaphore.api_key', env('SEMAPHORE_API_KEY', ''));
        $senderName = (string) config('services.semaphore.sender_name', env('SEMAPHORE_SENDER_NAME', ''));

        if ($apiKey === '') {
            Log::info('[SMS Simulated]', ['to' => $phone, 'message' => $message]);

            return [
                'status' => 'simulated',
                'response' => ['note' => 'SEMAPHORE_API_KEY not configured; logged locally.'],
            ];
        }

        $payload = [
            'apikey' => $apiKey,
            'number' => $phone,
            'message' => $message,
        ];

        if ($senderName !== '') {
            $payload['sendername'] = $senderName;
        }

        $response = Http::timeout(15)
            ->asForm()
            ->post('https://api.semaphore.co/api/v4/messages', $payload);

        if ($response->successful()) {
            return [
                'status' => 'sent',
                'response' => $response->json() ?? ['raw' => $response->body()],
            ];
        }

        return [
            'status' => 'failed',
            'response' => [
                'http_status' => $response->status(),
                'body' => $response->body(),
            ],
        ];
    }
}

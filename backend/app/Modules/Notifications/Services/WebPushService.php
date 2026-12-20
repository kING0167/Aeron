<?php

namespace App\Modules\Notifications\Services;

use App\Models\User;
use App\Modules\Notifications\Models\PushSubscription;
use App\Modules\Settings\Models\Setting;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\VAPID;
use Minishlink\WebPush\WebPush;

class WebPushService
{
    private const KEY_PUBLIC = 'webpush_vapid_public_key';

    private const KEY_PRIVATE = 'webpush_vapid_private_key';

    /**
     * Resolve VAPID keys from environment first, falling back to auto-generated keys persisted in Postgres settings.
     *
     * @return array{publicKey: string, privateKey: string, subject: string}|null
     */
    public function getVapidConfig(): ?array
    {
        $publicKey = trim((string) config('services.webpush.public_key', ''));
        $privateKey = trim((string) config('services.webpush.private_key', ''));

        if ($publicKey === '' || $privateKey === '') {
            $storedPub = trim((string) Setting::query()->where('key', self::KEY_PUBLIC)->value('value'));
            $storedPriv = trim((string) Setting::query()->where('key', self::KEY_PRIVATE)->value('value'));

            if ($storedPub !== '' && $storedPriv !== '') {
                $publicKey = $storedPub;
                $privateKey = $storedPriv;
            } else {
                try {
                    $generated = VAPID::createVapidKeys();
                    $publicKey = $generated['publicKey'];
                    $privateKey = $generated['privateKey'];

                    Setting::query()->updateOrCreate(
                        ['key' => self::KEY_PUBLIC],
                        ['value' => $publicKey, 'type' => 'string', 'group' => 'notifications', 'is_public' => false],
                    );
                    Setting::query()->updateOrCreate(
                        ['key' => self::KEY_PRIVATE],
                        ['value' => $privateKey, 'type' => 'string', 'group' => 'notifications', 'is_public' => false],
                    );
                } catch (\Throwable $e) {
                    Log::warning('Unable to auto-generate VAPID keys: '.$e->getMessage());

                    return null;
                }
            }
        }

        $rawSubject = trim((string) config('services.webpush.subject', ''));
        $subject = (str_starts_with($rawSubject, 'https://') || str_starts_with($rawSubject, 'mailto:'))
            ? $rawSubject
            : 'mailto:admin@aeron.ph';

        return [
            'publicKey' => $publicKey,
            'privateKey' => $privateKey,
            'subject' => $subject,
        ];
    }

    public function getPublicKey(): ?string
    {
        return $this->getVapidConfig()['publicKey'] ?? null;
    }

    /**
     * @param  array{endpoint: string, p256dh: string, auth: string, content_encoding?: string|null, device_label?: string|null, user_agent?: string|null}  $data
     */
    public function subscribe(User $user, array $data): PushSubscription
    {
        $endpoint = trim($data['endpoint']);
        $hash = hash('sha256', $endpoint);
        $encoding = in_array($data['content_encoding'] ?? '', ['aes128gcm', 'aesgcm'], true)
            ? (string) $data['content_encoding']
            : 'aes128gcm';

        return PushSubscription::query()->updateOrCreate(
            ['endpoint_hash' => $hash],
            [
                'user_id' => $user->id,
                'endpoint' => $endpoint,
                'public_key' => trim($data['p256dh']),
                'auth_token' => trim($data['auth']),
                'content_encoding' => $encoding,
                'device_label' => isset($data['device_label']) ? mb_substr(trim((string) $data['device_label']), 0, 160) : null,
                'user_agent' => isset($data['user_agent']) ? mb_substr(trim((string) $data['user_agent']), 0, 500) : null,
                'last_used_at' => now(),
            ],
        );
    }

    public function unsubscribe(User $user, ?string $endpoint = null): int
    {
        $query = PushSubscription::query()->where('user_id', $user->id);

        if ($endpoint !== null && trim($endpoint) !== '') {
            $query->where('endpoint_hash', hash('sha256', trim($endpoint)));
        }

        return $query->delete();
    }

    /**
     * Broadcast a push payload to all subscribed admin devices. Never throws so checkout is never blocked.
     *
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, pruned: int, total: int, errors: array<int, string>}
     */
    public function sendToAllAdmins(array $payload): array
    {
        $subs = PushSubscription::query()->get();

        return $this->sendToSubscriptions($subs, $payload);
    }

    /**
     * Send a push payload to all subscribed devices owned by a specific user.
     *
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, pruned: int, total: int, errors: array<int, string>}
     */
    public function sendToUser(User $user, array $payload): array
    {
        $subs = PushSubscription::query()->where('user_id', $user->id)->get();

        return $this->sendToSubscriptions($subs, $payload);
    }

    /**
     * @param  Collection<int, PushSubscription>  $subscriptions
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, pruned: int, total: int, errors: array<int, string>}
     */
    protected function sendToSubscriptions(Collection $subscriptions, array $payload): array
    {
        $total = $subscriptions->count();
        if ($total === 0) {
            return ['sent' => 0, 'failed' => 0, 'pruned' => 0, 'total' => 0, 'errors' => []];
        }

        $vapid = $this->getVapidConfig();
        if (! $vapid) {
            return [
                'sent' => 0,
                'failed' => $total,
                'pruned' => 0,
                'total' => $total,
                'errors' => ['VAPID keys are not configured on the server.'],
            ];
        }

        try {
            $webPush = new WebPush(
                ['VAPID' => $vapid],
                [
                    'TTL' => 3600,
                    'urgency' => 'high',
                ],
            );

            $encodedPayload = json_encode(array_merge([
                'title' => 'AERON Admin',
                'body' => '',
                'url' => '/orders',
                'icon' => '/apple-touch-icon.png',
                'badge' => '/apple-touch-icon.png',
            ], $payload), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

            /** @var array<string, PushSubscription> $byEndpoint */
            $byEndpoint = [];
            foreach ($subscriptions as $sub) {
                $byEndpoint[$sub->endpoint] = $sub;
                $webPush->queueNotification(
                    Subscription::create([
                        'endpoint' => $sub->endpoint,
                        'publicKey' => $sub->public_key,
                        'authToken' => $sub->auth_token,
                        'contentEncoding' => $sub->content_encoding ?: 'aes128gcm',
                    ]),
                    $encodedPayload ?: '{}',
                );
            }

            $sent = 0;
            $failed = 0;
            $pruned = 0;
            $errors = [];

            foreach ($webPush->flush() as $report) {
                $endpoint = $report->getRequest()->getUri()->__toString();
                $model = $byEndpoint[$endpoint] ?? null;

                if ($report->isSuccess()) {
                    $sent++;
                    $model?->update(['last_used_at' => now()]);
                } else {
                    $failed++;
                    $reason = $report->getReason();
                    $errors[] = $reason;

                    if ($report->isSubscriptionExpired() && $model) {
                        $model->delete();
                        $pruned++;
                    } else {
                        Log::warning('Web Push delivery failed', [
                            'endpoint' => mb_substr($endpoint, 0, 80),
                            'reason' => $reason,
                        ]);
                    }
                }
            }

            return [
                'sent' => $sent,
                'failed' => $failed,
                'pruned' => $pruned,
                'total' => $total,
                'errors' => $errors,
            ];
        } catch (\Throwable $e) {
            Log::warning('Web Push flush exception: '.$e->getMessage());

            return [
                'sent' => 0,
                'failed' => $total,
                'pruned' => 0,
                'total' => $total,
                'errors' => [$e->getMessage()],
            ];
        }
    }
}

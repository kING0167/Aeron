<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Notifications\Models\PushSubscription;
use App\Modules\Notifications\Services\WebPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PushSubscriptionController extends Controller
{
    public function status(Request $request, WebPushService $webPush): JsonResponse
    {
        $user = $request->user();
        $publicKey = $webPush->getPublicKey();

        $myDevices = PushSubscription::query()
            ->where('user_id', $user->id)
            ->orderByDesc('updated_at')
            ->get(['id', 'endpoint', 'device_label', 'last_used_at', 'created_at']);

        return response()->json([
            'configured' => $publicKey !== null && $publicKey !== '',
            'vapid_public_key' => $publicKey,
            'total_devices' => PushSubscription::query()->count(),
            'my_device_count' => $myDevices->count(),
            'devices' => $myDevices->map(fn (PushSubscription $sub) => [
                'id' => $sub->id,
                'endpoint' => $sub->endpoint,
                'device_label' => $sub->device_label ?: 'Registered Device',
                'last_used_at' => $sub->last_used_at?->toIso8601String(),
                'created_at' => $sub->created_at?->toIso8601String(),
            ])->values(),
        ]);
    }

    public function subscribe(Request $request, WebPushService $webPush): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'url', 'max:2000'],
            'keys' => ['required', 'array'],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
            'content_encoding' => ['sometimes', 'nullable', 'in:aes128gcm,aesgcm'],
            'device_label' => ['sometimes', 'nullable', 'string', 'max:160'],
        ]);

        $sub = $webPush->subscribe($request->user(), [
            'endpoint' => $data['endpoint'],
            'p256dh' => $data['keys']['p256dh'],
            'auth' => $data['keys']['auth'],
            'content_encoding' => $data['content_encoding'] ?? 'aes128gcm',
            'device_label' => $data['device_label'] ?? null,
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Push notifications enabled on this device.',
            'data' => [
                'id' => $sub->id,
                'device_label' => $sub->device_label,
                'created_at' => $sub->created_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function unsubscribe(Request $request, WebPushService $webPush): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        $deleted = $webPush->unsubscribe($request->user(), $data['endpoint'] ?? null);

        return response()->json([
            'message' => $deleted > 0 ? 'Push notifications disabled for this device.' : 'No active subscription found.',
            'deleted' => $deleted,
        ]);
    }

    public function test(Request $request, WebPushService $webPush): JsonResponse
    {
        $result = $webPush->sendToUser($request->user(), [
            'title' => 'AERON Push Alerts Active',
            'body' => 'You will receive instant lock-screen alerts here whenever a new online order arrives.',
            'url' => '/orders',
            'tag' => 'aeron-test-push',
        ]);

        if ($result['total'] === 0) {
            return response()->json([
                'message' => 'Enable push notifications on this device first before sending a test.',
                'result' => $result,
            ], 422);
        }

        if ($result['sent'] === 0) {
            return response()->json([
                'message' => 'Push test could not be delivered. Please disable and re-enable notifications on this device.',
                'result' => $result,
            ], 502);
        }

        return response()->json([
            'message' => "Test push notification sent to {$result['sent']} device(s).",
            'result' => $result,
        ]);
    }
}

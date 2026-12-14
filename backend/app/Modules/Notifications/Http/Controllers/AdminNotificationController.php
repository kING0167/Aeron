<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Notifications\Models\AdminNotification;
use App\Modules\Notifications\Services\AdminNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminNotificationController extends Controller
{
    public function index(Request $request, AdminNotificationService $service): JsonResponse
    {
        $limit = max(5, min(50, $request->integer('limit', 25)));

        return response()->json($service->getFeed($limit));
    }

    public function markRead(AdminNotification $notification): JsonResponse
    {
        if (! $notification->read_at) {
            $notification->update(['read_at' => now()]);
        }

        return response()->json(['data' => $notification]);
    }

    public function markAllRead(): JsonResponse
    {
        $updated = AdminNotification::query()
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'message' => 'All notifications marked as read.',
            'updated_count' => $updated,
        ]);
    }

    public function destroy(AdminNotification $notification): JsonResponse
    {
        $notification->delete();

        return response()->json(['message' => 'Notification dismissed.']);
    }

    public function clearRead(): JsonResponse
    {
        $deleted = AdminNotification::query()
            ->whereNotNull('read_at')
            ->delete();

        return response()->json([
            'message' => 'Cleared read notifications.',
            'deleted_count' => $deleted,
        ]);
    }
}

<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Notifications\Models\SmsLog;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SmsLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $logs = SmsLog::query()
            ->when($request->filled('trigger_type'), fn ($q) => $q->where('trigger_type', $request->string('trigger_type')))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 30));

        return response()->json($logs);
    }

    public function broadcastNewStock(Request $request, SmsNotificationService $smsService): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:320'],
        ]);

        $queued = $smsService->broadcastNewStock($data['message']);

        return response()->json([
            'message' => "Queued {$queued} marketing SMS message(s) to opted-in customers.",
            'queued_count' => $queued,
        ]);
    }

    public function destroy(SmsLog $smsLog, AuditLogger $auditLogger): JsonResponse
    {
        $auditLogger->log('sms.log_deleted', SmsLog::class, $smsLog->id, [
            'recipient_phone' => $smsLog->recipient_phone,
            'trigger_type' => $smsLog->trigger_type,
            'status' => $smsLog->status,
        ]);

        $smsLog->delete();

        return response()->json(['message' => 'SMS notification log deleted.']);
    }
}

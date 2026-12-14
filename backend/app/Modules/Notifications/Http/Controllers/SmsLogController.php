<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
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
            'message' => "Queued {$queued} SMS message(s) to active customers.",
            'queued_count' => $queued,
        ]);
    }

    public function sendDirect(Request $request, SmsNotificationService $smsService, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:32'],
            'message' => ['required', 'string', 'max:320'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
        ]);

        $customer = ! empty($data['customer_id'])
            ? Customer::query()->find((int) $data['customer_id'])
            : Customer::query()->where('phone', Customer::normalizePhone($data['phone']))->first();

        $log = $smsService->queueSms(
            phone: $data['phone'],
            triggerType: 'direct_message',
            message: trim($data['message']),
            reference: $customer,
        );

        $freshLog = $log->fresh();
        $auditLogger->log('sms.direct_sent', SmsLog::class, $log->id, [
            'recipient_phone' => $log->recipient_phone,
            'customer_id' => $customer?->id,
            'status' => $freshLog?->status ?? $log->status,
        ]);

        $statusLabel = ($freshLog?->status ?? $log->status) === 'sent' ? 'Sent' : 'Queued';

        return response()->json([
            'message' => "{$statusLabel} SMS to {$log->recipient_phone}.",
            'data' => $freshLog ?? $log,
        ], 201);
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

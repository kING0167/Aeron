<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\AuditLog;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function index(SettingsService $settingsService): JsonResponse
    {
        return response()->json([
            'settings' => $settingsService->all(false),
            'locations' => Location::query()->orderByDesc('is_default')->orderBy('name')->get(),
        ]);
    }

    public function publicSettings(SettingsService $settingsService): JsonResponse
    {
        return response()->json([
            'settings' => $settingsService->all(true),
        ]);
    }

    public function update(Request $request, SettingsService $settingsService, AuditLogger $auditLogger): JsonResponse
    {
        $allowedKeys = array_keys(SettingsService::defaults());
        $data = $request->validate([
            'settings' => ['required', 'array'],
            'settings.store_name' => ['sometimes', 'string', 'max:120'],
            'settings.store_phone' => ['sometimes', 'string', 'max:40'],
            'settings.store_address' => ['sometimes', 'string', 'max:500'],
            'settings.owner_sms_phone' => ['sometimes', 'string', 'max:40'],
            'settings.delivery_fee' => ['sometimes', 'numeric', 'min:0'],
            'settings.free_delivery_threshold' => ['sometimes', 'numeric', 'min:0'],
            'settings.min_order_amount' => ['sometimes', 'numeric', 'min:0'],
            'settings.max_qty_per_item' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'settings.operating_hours' => ['sometimes', 'string', 'max:200'],
            'settings.return_window_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'settings.default_low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'settings.gcash_account' => ['sometimes', 'nullable', 'string', 'max:200'],
            'settings.maya_account' => ['sometimes', 'nullable', 'string', 'max:200'],
            'settings.bank_account' => ['sometimes', 'nullable', 'string', 'max:200'],
            'settings.ollama_model' => ['sometimes', 'string', 'max:80'],
        ]);

        $filtered = array_intersect_key($data['settings'], array_flip($allowedKeys));
        $updated = $settingsService->updateMany($filtered);

        $auditLogger->log('settings.updated', 'settings', null, ['keys' => array_keys($filtered)]);

        return response()->json([
            'settings' => $updated,
        ]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $logs = AuditLog::query()
            ->with('user:id,name,email')
            ->when($request->filled('action'), fn ($q) => $q->where('action', $request->string('action')))
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 30));

        return response()->json($logs);
    }
}

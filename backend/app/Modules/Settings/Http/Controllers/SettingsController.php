<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\AuditLog;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use App\Services\PublicUploadStorage;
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
            'settings.storefront_url' => ['sometimes', 'nullable', 'string', 'max:255'],
            'settings.store_phone' => ['sometimes', 'string', 'max:40'],
            'settings.store_address' => ['sometimes', 'string', 'max:500'],
            'settings.owner_sms_phone' => ['sometimes', 'string', 'max:40'],
            'settings.owner_new_order_sms_enabled' => ['sometimes', 'boolean'],
            'settings.delivery_fee' => ['sometimes', 'numeric', 'min:0'],
            'settings.free_delivery_threshold' => ['sometimes', 'numeric', 'min:0'],
            'settings.enable_delivery' => ['sometimes', 'boolean'],
            'settings.enable_meetup' => ['sometimes', 'boolean'],
            'settings.enable_stall_dropoff' => ['sometimes', 'boolean'],
            'settings.pickup_stall_name' => ['sometimes', 'nullable', 'string', 'max:200'],
            'settings.pickup_stall_location' => ['sometimes', 'nullable', 'string', 'max:500'],
            'settings.pickup_stall_lat' => ['sometimes', 'numeric', 'between:-90,90'],
            'settings.pickup_stall_lng' => ['sometimes', 'numeric', 'between:-180,180'],
            'settings.pickup_stall_image' => ['sometimes', 'nullable', 'string', 'max:500'],
            'settings.min_order_amount' => ['sometimes', 'numeric', 'min:0'],
            'settings.max_qty_per_item' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'settings.operating_hours' => ['sometimes', 'string', 'max:200'],
            'settings.return_window_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'settings.default_low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'settings.gcash_qr_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'settings.bank_qr_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'settings.ollama_model' => ['sometimes', 'string', 'max:80'],
        ]);

        $filtered = array_intersect_key($data['settings'], array_flip($allowedKeys));
        $updated = $settingsService->updateMany($filtered);

        $auditLogger->log('settings.updated', 'settings', null, ['keys' => array_keys($filtered)]);

        return response()->json([
            'settings' => $updated,
        ]);
    }

    public function uploadPaymentQr(Request $request, SettingsService $settingsService, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'method' => ['required', 'in:gcash,bank_transfer'],
            'qr_image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $key = $data['method'] === 'gcash' ? 'gcash_qr_url' : 'bank_qr_url';
        $previousUrl = (string) ($settingsService->all(false)[$key] ?? '');

        $stored = PublicUploadStorage::store($request->file('qr_image'), 'payment-qr');
        $url = PublicUploadStorage::url($stored) ?? '/storage/'.ltrim($stored, '/');

        $updated = $settingsService->updateMany([$key => $url]);
        if ($previousUrl !== '' && $previousUrl !== $url) {
            PublicUploadStorage::delete($previousUrl);
        }
        $auditLogger->log('settings.payment_qr_updated', 'settings', null, [
            'method' => $data['method'],
            'url' => $url,
        ]);

        return response()->json([
            'message' => 'Payment QR updated.',
            'url' => $url,
            'settings' => $updated,
        ]);
    }

    public function uploadStallImage(Request $request, SettingsService $settingsService, AuditLogger $auditLogger): JsonResponse
    {
        $request->validate([
            'stall_image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $previousUrl = (string) ($settingsService->all(false)['pickup_stall_image'] ?? '');

        $stored = PublicUploadStorage::store($request->file('stall_image'), 'stall');
        $url = PublicUploadStorage::url($stored) ?? '/storage/'.ltrim($stored, '/');

        $updated = $settingsService->updateMany(['pickup_stall_image' => $url]);
        if ($previousUrl !== '' && $previousUrl !== $url) {
            PublicUploadStorage::delete($previousUrl);
        }

        $auditLogger->log('settings.stall_image_updated', 'settings', null, [
            'url' => $url,
        ]);

        return response()->json([
            'message' => 'Stall drop-off photo updated.',
            'url' => $url,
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

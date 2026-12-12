<?php

namespace App\Modules\Purchasing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Purchasing\Actions\ReceivePurchaseAction;
use App\Modules\Purchasing\Models\Purchase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PurchaseController extends Controller
{
    public function index(): JsonResponse
    {
        $purchases = Purchase::query()
            ->with(['supplier:id,name', 'receiver:id,name', 'items.variant.product:id,name'])
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json($purchases);
    }

    public function show(Purchase $purchase): JsonResponse
    {
        return response()->json([
            'data' => $purchase->load(['supplier', 'receiver:id,name', 'items.variant.product']),
        ]);
    }

    public function store(
        Request $request,
        ReceivePurchaseAction $receivePurchase,
    ): JsonResponse {
        $data = $request->validate([
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'notes' => ['nullable', 'string', 'max:500'],
            'notify_opted_in_customers' => ['sometimes', 'boolean'],
            'sms_message' => ['nullable', 'string', 'max:320'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ]);

        $purchase = $receivePurchase->execute(
            supplierId: (int) $data['supplier_id'],
            items: $data['items'],
            notes: $data['notes'] ?? null,
        );

        $smsQueued = 0;
        if (! empty($data['notify_opted_in_customers']) && class_exists(SmsNotificationService::class)) {
            $itemLabels = $purchase->items
                ->map(fn ($i) => "{$i->variant->product->name} ({$i->variant->flavor})")
                ->take(3)
                ->implode(', ');
            $message = $data['sms_message']
                ?: "New stock now available: {$itemLabels}. Reply STOP to opt out.";
            $smsQueued = app(SmsNotificationService::class)->broadcastNewStock($message, $purchase);
        }

        return response()->json([
            'data' => $purchase,
            'sms_queued' => $smsQueued,
        ], 201);
    }
}

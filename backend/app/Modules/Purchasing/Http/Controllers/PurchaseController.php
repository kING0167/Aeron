<?php

namespace App\Modules\Purchasing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Purchasing\Actions\ReceivePurchaseAction;
use App\Modules\Purchasing\Models\Purchase;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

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

    public function destroy(
        Purchase $purchase,
        RecordStockMovementAction $recordStockMovement,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $ref = $purchase->reference_number;
        $purchaseId = $purchase->id;

        DB::transaction(function () use ($purchase, $recordStockMovement, $ref): void {
            $purchase->load('items');

            // Reverse received stock (clamped to current available so on_hand never goes negative)
            foreach ($purchase->items as $item) {
                $inv = Inventory::query()
                    ->where('variant_id', $item->variant_id)
                    ->where('location_id', $purchase->location_id)
                    ->lockForUpdate()
                    ->first();

                if ($inv && $inv->available > 0) {
                    $deduct = min($item->quantity, $inv->available);
                    if ($deduct > 0) {
                        $recordStockMovement->execute(
                            variantId: $item->variant_id,
                            type: StockMovementType::ADJUSTMENT,
                            quantity: -$deduct,
                            locationId: $purchase->location_id,
                            unitCost: (float) $item->unit_cost,
                            referenceType: Purchase::class,
                            referenceId: $purchase->id,
                            reason: "Reversed deleted purchase {$ref}",
                            checkAvailable: true,
                        );
                    }
                }
            }

            $purchase->items()->delete();
            $purchase->delete();
        });

        $auditLogger->log('purchasing.purchase.deleted', Purchase::class, $purchaseId, [
            'reference_number' => $ref,
        ]);

        return response()->json(['message' => "Purchase {$ref} deleted and stock reversed."]);
    }
}

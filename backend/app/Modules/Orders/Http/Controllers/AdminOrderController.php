<?php

namespace App\Modules\Orders\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Actions\ReleaseStockReservationAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Orders\Actions\ProcessDeviceReturnAction;
use App\Modules\Orders\Actions\UpdateOrderStatusAction;
use App\Modules\Orders\Actions\VerifyPaymentAction;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Models\DeliveryLocation;
use App\Modules\Orders\Models\DeviceReturn;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderStatusHistory;
use App\Modules\Orders\Models\Payment;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AdminOrderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $orders = Order::query()
            ->with(['items', 'payments', 'customer:id,name,phone,is_blocked'])
            ->when($request->filled('channel'), fn ($q) => $q->where('channel', $request->string('channel')))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
            ->when($request->filled('payment_status'), fn ($q) => $q->where('payment_status', $request->string('payment_status')))
            ->when($request->filled('search'), function ($q) use ($request): void {
                $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
                $q->where(function ($inner) use ($term): void {
                    $inner->whereRaw('LOWER(order_number) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(COALESCE(customer_name, \'\')) LIKE ?', [$term])
                        ->orWhereRaw('COALESCE(customer_phone, \'\') LIKE ?', [$term]);
                });
            })
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 25));

        return response()->json($orders);
    }

    public function show(Order $order): JsonResponse
    {
        $order->load([
            'items.variant.product:id,name,is_device',
            'payments.verifier:id,name',
            'statusHistory.changer:id,name',
            'customer',
            'returns.items',
            'returns.replacementOrder',
        ]);

        return response()->json(['data' => $order]);
    }

    public function updateStatus(
        Request $request,
        Order $order,
        UpdateOrderStatusAction $updateOrderStatus,
    ): JsonResponse {
        $data = $request->validate([
            'status' => ['required', 'in:confirmed,out_for_delivery,ready_for_pickup,delivered,failed_delivery,cancelled'],
            'note' => ['nullable', 'string', 'max:500'],
            'id_verified' => ['sometimes', 'boolean'],
        ]);

        $updated = $updateOrderStatus->execute(
            order: $order,
            newStatus: OrderStatus::from($data['status']),
            note: $data['note'] ?? null,
            idVerified: (bool) ($data['id_verified'] ?? false),
        );

        return response()->json(['data' => $updated]);
    }

    public function verifyPayment(
        Request $request,
        Payment $payment,
        VerifyPaymentAction $verifyPayment,
    ): JsonResponse {
        $data = $request->validate([
            'approved' => ['required', 'boolean'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $updated = $verifyPayment->execute(
            payment: $payment,
            approved: (bool) $data['approved'],
            notes: $data['notes'] ?? null,
        );

        return response()->json(['data' => $updated]);
    }

    public function processReturn(
        Request $request,
        Order $order,
        ProcessDeviceReturnAction $processReturn,
    ): JsonResponse {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
            'issue_replacement' => ['sometimes', 'boolean'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.order_item_id' => ['required', 'integer', 'exists:order_items,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.disposition' => ['required', 'in:restock,damaged'],
        ]);

        $deviceReturn = $processReturn->execute(
            order: $order,
            reason: $data['reason'],
            items: $data['items'],
            issueReplacement: (bool) ($data['issue_replacement'] ?? true),
        );

        return response()->json(['data' => $deviceReturn], 201);
    }

    public function returnsIndex(): JsonResponse
    {
        $returns = DeviceReturn::query()
            ->with(['order:id,order_number,customer_name', 'replacementOrder:id,order_number', 'items.variant.product:id,name', 'processor:id,name'])
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json($returns);
    }

    public function recordDeliveryLocation(Request $request, Order $order): JsonResponse
    {
        if (! in_array($order->status, [OrderStatus::CONFIRMED->value, OrderStatus::OUT_FOR_DELIVERY->value], true)) {
            return response()->json([
                'message' => 'Live location can only be shared for confirmed or out-for-delivery orders.',
            ], 422);
        }

        $data = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
        ]);

        $ping = DeliveryLocation::query()->create([
            'order_id' => $order->id,
            'latitude' => (float) $data['latitude'],
            'longitude' => (float) $data['longitude'],
            'accuracy' => isset($data['accuracy']) ? (float) $data['accuracy'] : null,
            'recorded_at' => now(),
        ]);

        return response()->json(['data' => $ping], 201);
    }

    public function clearDeliveryLocation(Order $order): JsonResponse
    {
        DeliveryLocation::query()->where('order_id', $order->id)->delete();

        return response()->json(['message' => 'Live location sharing stopped.']);
    }

    public function waiveDeliveryFee(Order $order, AuditLogger $auditLogger): JsonResponse
    {
        if (! in_array($order->status, [OrderStatus::PLACED->value, OrderStatus::CONFIRMED->value, OrderStatus::OUT_FOR_DELIVERY->value, OrderStatus::READY_FOR_PICKUP->value], true)) {
            return response()->json([
                'message' => 'Delivery fee can only be waived on active orders.',
            ], 422);
        }

        if ((float) $order->delivery_fee <= 0) {
            return response()->json([
                'message' => 'This order already has ₱0 delivery fee.',
            ], 422);
        }

        $previousFee = (float) $order->delivery_fee;

        DB::transaction(function () use ($order, $previousFee, $auditLogger): void {
            $newTotal = max(0.0, round((float) $order->subtotal - (float) $order->discount, 2));
            $order->delivery_fee = 0;
            $order->total = $newTotal;
            $order->save();

            // Update any pending cash/COD/pay-at-stall payment amount so handoff matches new total
            foreach ($order->payments()->get() as $payment) {
                if (in_array($payment->method, ['cod', 'pay_at_stall'], true) && $payment->status !== 'paid') {
                    $payment->update(['amount' => $newTotal]);
                }
            }

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => $order->status,
                'to_status' => $order->status,
                'note' => sprintf('Delivery fee (PHP %.2f) waived by store (along-the-way / free delivery).', $previousFee),
                'changed_by' => auth()->id(),
                'created_at' => now(),
            ]);

            $auditLogger->log('orders.delivery_fee_waived', Order::class, $order->id, [
                'order_number' => $order->order_number,
                'previous_fee' => $previousFee,
                'new_total' => $newTotal,
            ]);
        });

        return response()->json([
            'message' => 'Delivery fee waived (₱0.00).',
            'data' => $order->fresh([
                'items.variant.product:id,name,is_device',
                'payments.verifier:id,name',
                'statusHistory.changer:id,name',
                'customer',
                'returns.items',
                'returns.replacementOrder',
            ]),
        ]);
    }

    public function destroy(
        Order $order,
        ReleaseStockReservationAction $releaseReservation,
        RecordStockMovementAction $recordStockMovement,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $orderNumber = $order->order_number;
        $proofPaths = [];

        DB::transaction(function () use ($order, $releaseReservation, $recordStockMovement, $auditLogger, &$proofPaths): void {
            $order->load(['items', 'payments', 'returns']);

            if ($order->status === OrderStatus::PLACED->value) {
                foreach ($order->items as $item) {
                    $hasInventory = Inventory::query()
                        ->where('variant_id', $item->variant_id)
                        ->where('location_id', $order->location_id)
                        ->exists();

                    if ($hasInventory) {
                        $releaseReservation->execute(
                            variantId: $item->variant_id,
                            quantity: $item->quantity,
                            locationId: $order->location_id,
                        );
                    }
                }
            } elseif (in_array($order->status, [OrderStatus::CONFIRMED->value, OrderStatus::OUT_FOR_DELIVERY->value, OrderStatus::READY_FOR_PICKUP->value], true)) {
                foreach ($order->items as $item) {
                    $hasInventory = Inventory::query()
                        ->where('variant_id', $item->variant_id)
                        ->where('location_id', $order->location_id)
                        ->exists();

                    if ($hasInventory) {
                        $recordStockMovement->execute(
                            variantId: $item->variant_id,
                            type: StockMovementType::RETURN_RESTOCK,
                            quantity: $item->quantity,
                            locationId: $order->location_id,
                            unitCost: (float) $item->unit_cost,
                            referenceType: Order::class,
                            referenceId: $order->id,
                            reason: "Deleted order {$order->order_number}",
                            checkAvailable: false,
                        );
                    }
                }
            }

            foreach ($order->payments as $payment) {
                if (! empty($payment->proof_image_path)) {
                    $proofPaths[] = $payment->proof_image_path;
                }
            }

            // Remove child returns first (returns.order_id & return_items.order_item_id use restrictOnDelete)
            foreach ($order->returns as $deviceReturn) {
                $deviceReturn->delete();
            }

            $auditLogger->log('orders.deleted', Order::class, $order->id, [
                'order_number' => $order->order_number,
                'channel' => $order->channel,
                'status' => $order->status,
                'total' => $order->total,
            ]);

            $order->delete();
        });

        foreach ($proofPaths as $path) {
            Storage::disk('public')->delete($path);
        }

        return response()->json(['message' => "Order {$orderNumber} deleted."]);
    }
}

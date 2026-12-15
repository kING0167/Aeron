<?php

namespace App\Modules\Orders\Actions;

use App\Modules\Inventory\Actions\CommitReservedStockAction;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Actions\ReleaseStockReservationAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Notifications\Services\AdminNotificationService;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\DeliveryLocation;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderStatusHistory;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UpdateOrderStatusAction
{
    public function __construct(
        private readonly CommitReservedStockAction $commitReservedStock,
        private readonly ReleaseStockReservationAction $releaseStockReservation,
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly SmsNotificationService $smsService,
        private readonly AdminNotificationService $adminNotifications,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function execute(
        Order $order,
        OrderStatus $newStatus,
        ?string $note = null,
        bool $idVerified = false,
        bool $initiatedByCustomer = false,
        ?int $userId = null,
    ): Order {
        $allowed = [
            OrderStatus::PLACED->value => [OrderStatus::CONFIRMED->value, OrderStatus::CANCELLED->value],
            OrderStatus::CONFIRMED->value => [OrderStatus::OUT_FOR_DELIVERY->value, OrderStatus::READY_FOR_PICKUP->value, OrderStatus::CANCELLED->value],
            OrderStatus::OUT_FOR_DELIVERY->value => [OrderStatus::DELIVERED->value, OrderStatus::FAILED_DELIVERY->value],
            OrderStatus::READY_FOR_PICKUP->value => [OrderStatus::DELIVERED->value, OrderStatus::FAILED_DELIVERY->value, OrderStatus::CANCELLED->value],
        ];

        if ($newStatus === OrderStatus::DELIVERED && ! $idVerified) {
            throw ValidationException::withMessages([
                'id_verified' => ['You must confirm that the customer presented a valid 18+ ID upon delivery.'],
            ]);
        }

        $updatedOrder = DB::transaction(function () use (
            $order,
            $allowed,
            $newStatus,
            $note,
            $idVerified,
            $userId
        ): Order {
            // Row-level lock prevents concurrent double-clicks from passing transition checks and firing duplicate SMS
            $order = Order::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $fromStatus = $order->status;

            if (! isset($allowed[$fromStatus]) || ! in_array($newStatus->value, $allowed[$fromStatus], true)) {
                throw ValidationException::withMessages([
                    'status' => ["Cannot transition order from '{$fromStatus}' to '{$newStatus->value}'."],
                ]);
            }

            $order->load('items', 'payments');

            if ($fromStatus === OrderStatus::PLACED->value && $newStatus === OrderStatus::CONFIRMED) {
                foreach ($order->items as $item) {
                    $this->commitReservedStock->execute(
                        variantId: $item->variant_id,
                        quantity: $item->quantity,
                        locationId: $order->location_id,
                        unitCost: (float) $item->unit_cost,
                        referenceType: Order::class,
                        referenceId: $order->id,
                        reason: "Online order {$order->order_number} confirmed",
                        userId: $userId,
                    );
                }
            } elseif ($fromStatus === OrderStatus::PLACED->value && $newStatus === OrderStatus::CANCELLED) {
                foreach ($order->items as $item) {
                    $this->releaseStockReservation->execute(
                        variantId: $item->variant_id,
                        quantity: $item->quantity,
                        locationId: $order->location_id,
                    );
                }
                $order->cancellation_reason = $note;
            } elseif (
                ($fromStatus === OrderStatus::CONFIRMED->value && $newStatus === OrderStatus::CANCELLED)
                || ($fromStatus === OrderStatus::OUT_FOR_DELIVERY->value && $newStatus === OrderStatus::FAILED_DELIVERY)
                || ($fromStatus === OrderStatus::READY_FOR_PICKUP->value && in_array($newStatus, [OrderStatus::FAILED_DELIVERY, OrderStatus::CANCELLED], true))
            ) {
                foreach ($order->items as $item) {
                    $this->recordStockMovement->execute(
                        variantId: $item->variant_id,
                        type: StockMovementType::RETURN_RESTOCK,
                        quantity: $item->quantity,
                        locationId: $order->location_id,
                        unitCost: (float) $item->unit_cost,
                        referenceType: Order::class,
                        referenceId: $order->id,
                        reason: "Order {$order->order_number} {$newStatus->value}",
                        userId: $userId,
                        checkAvailable: false,
                    );
                }
                if ($newStatus === OrderStatus::CANCELLED) {
                    $order->cancellation_reason = $note;
                }
                // Privacy: delete live delivery pings when delivery ends
                DeliveryLocation::query()->where('order_id', $order->id)->delete();
            } elseif ($newStatus === OrderStatus::DELIVERED) {
                $order->id_verified_at = now();
                // Mark COD / Pay-at-Stall payment as paid upon handoff/pickup
                foreach ($order->payments as $payment) {
                    if (in_array($payment->method, ['cod', 'pay_at_stall'], true) && $payment->status !== PaymentStatus::PAID->value) {
                        $payment->update([
                            'status' => PaymentStatus::PAID->value,
                            'verified_by' => $userId ?? auth()->id(),
                            'verified_at' => now(),
                        ]);
                    }
                }
                $order->payment_status = PaymentStatus::PAID->value;
                // Privacy: purge live GPS pings once delivered
                DeliveryLocation::query()->where('order_id', $order->id)->delete();
            }

            $order->status = $newStatus->value;
            $order->save();

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => $fromStatus,
                'to_status' => $newStatus->value,
                'note' => $note,
                'changed_by' => $userId ?? auth()->id(),
                'created_at' => now(),
            ]);

            $this->auditLogger->log('orders.status_updated', Order::class, $order->id, [
                'order_number' => $order->order_number,
                'from' => $fromStatus,
                'to' => $newStatus->value,
                'id_verified' => $idVerified,
                'note' => $note,
            ], $userId);

            return $order->fresh(['items', 'payments', 'statusHistory', 'customer']);
        });

        // Dispatch SMS triggers outside the DB transaction
        if ($newStatus === OrderStatus::OUT_FOR_DELIVERY) {
            $this->smsService->notifyCustomerOutForDelivery($updatedOrder);
        } elseif ($newStatus === OrderStatus::READY_FOR_PICKUP) {
            $this->smsService->notifyCustomerReadyForPickup($updatedOrder);
        } elseif ($newStatus === OrderStatus::CANCELLED && ! $initiatedByCustomer) {
            $this->smsService->notifyCustomerOrderCancelled($updatedOrder, $note);
        } elseif ($newStatus === OrderStatus::CANCELLED && $initiatedByCustomer) {
            $this->adminNotifications->notifyCustomerCancelled($updatedOrder, $note);
        }

        return $updatedOrder;
    }
}

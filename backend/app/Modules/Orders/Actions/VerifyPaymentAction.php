<?php

namespace App\Modules\Orders\Actions;

use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\Payment;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VerifyPaymentAction
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function execute(Payment $payment, bool $approved, ?string $notes = null, ?int $userId = null): Payment
    {
        if (! in_array($payment->status, ['pending', PaymentStatus::FOR_VERIFICATION->value], true)) {
            throw ValidationException::withMessages([
                'payment' => ["Payment cannot be verified from status '{$payment->status}'."],
            ]);
        }

        return DB::transaction(function () use ($payment, $approved, $notes, $userId): Payment {
            $newStatus = $approved ? PaymentStatus::PAID->value : PaymentStatus::REJECTED->value;

            $payment->update([
                'status' => $newStatus,
                'verified_by' => $userId ?? auth()->id(),
                'verified_at' => now(),
                'notes' => $notes ?? $payment->notes,
            ]);

            /** @var Order $order */
            $order = $payment->order;
            $order->payment_status = $newStatus;
            $order->save();

            $this->auditLogger->log('orders.payment_verified', Payment::class, $payment->id, [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'approved' => $approved,
                'notes' => $notes,
            ], $userId);

            return $payment->fresh();
        });
    }
}

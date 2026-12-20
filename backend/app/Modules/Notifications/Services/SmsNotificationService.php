<?php

namespace App\Modules\Notifications\Services;

use App\Modules\Customers\Models\Customer;
use App\Modules\Notifications\Jobs\SendSmsJob;
use App\Modules\Notifications\Models\SmsLog;
use App\Modules\Orders\Models\Order;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Database\Eloquent\Model;

class SmsNotificationService
{
    public function __construct(
        private readonly SettingsService $settings,
    ) {}

    public function queueSms(
        string $phone,
        string $triggerType,
        string $message,
        ?Model $reference = null,
    ): SmsLog {
        $normalizedPhone = Customer::normalizePhone($phone);
        $cleanMessage = trim($message);

        // 1. Order-lifecycle deduplication: never send the same order status SMS twice for the same order
        $singlePerReferenceTriggers = ['new_order_owner', 'out_for_delivery', 'ready_for_pickup', 'order_cancelled'];
        if ($reference && in_array($triggerType, $singlePerReferenceTriggers, true)) {
            $existing = SmsLog::query()
                ->where('reference_type', $reference::class)
                ->where('reference_id', $reference->getKey())
                ->where('trigger_type', $triggerType)
                ->where('recipient_phone', $normalizedPhone)
                ->whereIn('status', ['queued', 'sent', 'simulated'])
                ->latest('id')
                ->first();

            if ($existing) {
                return $existing;
            }
        }

        // 2. Short-window deduplication (60s) to block double-clicks / duplicate retries on direct & broadcast SMS
        $recentDuplicate = SmsLog::query()
            ->where('recipient_phone', $normalizedPhone)
            ->where('trigger_type', $triggerType)
            ->where('message', $cleanMessage)
            ->whereIn('status', ['queued', 'sent', 'simulated'])
            ->where('created_at', '>=', now()->subSeconds(60))
            ->latest('id')
            ->first();

        if ($recentDuplicate) {
            return $recentDuplicate;
        }

        $log = SmsLog::query()->create([
            'recipient_phone' => $normalizedPhone,
            'trigger_type' => $triggerType,
            'message' => $cleanMessage,
            'provider' => 'semaphore',
            'status' => 'queued',
            'reference_type' => $reference ? $reference::class : null,
            'reference_id' => $reference?->getKey(),
        ]);

        SendSmsJob::dispatch($log->id);

        return $log;
    }

    public function notifyOwnerNewOrder(Order $order): ?SmsLog
    {
        if (! $this->settings->getBool('owner_new_order_sms_enabled', false)) {
            return null;
        }

        $ownerPhone = $this->settings->getString('owner_sms_phone');
        if ($ownerPhone === '') {
            return null;
        }

        $msg = sprintf(
            'New order %s (PHP %s) from %s (%s). Please review and call customer to confirm.',
            $order->order_number,
            number_format((float) $order->total, 2),
            $order->customer_name ?? 'Guest',
            $order->customer_phone ?? 'N/A',
        );

        return $this->queueSms($ownerPhone, 'new_order_owner', $msg, $order);
    }

    public function notifyCustomerOutForDelivery(Order $order): ?SmsLog
    {
        if (! $order->customer_phone) {
            return null;
        }

        // Avoid clickable URLs in SMS (PH telcos like Smart/TNT silently drop SMS with https:// links under NTC anti-smishing rules).
        // Keep under 160 chars (1 SMS segment) and instruct buyer to paste their Order Number on the Track Order page.
        if ($order->fulfillment_type === 'meetup') {
            $msg = "AERON: Your meet-up order {$order->order_number} is on the way! Ready an 18+ ID. Paste your order number on our Track Order page to track live.";
        } else {
            $msg = "AERON: Your order {$order->order_number} is out for delivery! Ready an 18+ ID. Paste your order number on our Track Order page to track live.";
        }

        return $this->queueSms($order->customer_phone, 'out_for_delivery', $msg, $order);
    }

    public function notifyCustomerReadyForPickup(Order $order): ?SmsLog
    {
        if (! $order->customer_phone) {
            return null;
        }

        $stallName = trim($this->settings->getString('pickup_stall_name', 'Dropline Stall #10 Mabini Shopping Center'));
        if ($stallName === '') {
            $stallName = 'our drop-off stall';
        }

        $msg = "AERON: Order {$order->order_number} is ready at {$stallName}. Bring an 18+ ID. Paste your order number on our Track Order page.";

        return $this->queueSms($order->customer_phone, 'ready_for_pickup', $msg, $order);
    }

    public function notifyCustomerOrderCancelled(Order $order, ?string $reason = null): ?SmsLog
    {
        if (! $order->customer_phone) {
            return null;
        }

        $suffix = $reason ? " Reason: {$reason}" : '';
        $msg = "AERON: Your order {$order->order_number} has been cancelled.{$suffix}";

        return $this->queueSms($order->customer_phone, 'order_cancelled', $msg, $order);
    }

    public function broadcastNewStock(string $message, ?Model $reference = null): int
    {
        $customers = Customer::query()
            ->where('is_blocked', false)
            ->whereNotNull('phone')
            ->where('phone', '!=', '')
            ->get();

        foreach ($customers as $customer) {
            $this->queueSms($customer->phone, 'new_stock_marketing', $message, $reference);
        }

        return $customers->count();
    }

    private function storefrontBaseUrl(): string
    {
        $configured = trim($this->settings->getString('storefront_url', ''));
        if ($configured !== '') {
            return rtrim($configured, '/');
        }

        return rtrim((string) env('FRONTEND_STOREFRONT_URL', 'http://localhost:4200'), '/');
    }
}

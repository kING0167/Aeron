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
        $log = SmsLog::query()->create([
            'recipient_phone' => Customer::normalizePhone($phone),
            'trigger_type' => $triggerType,
            'message' => $message,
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

        $storefrontUrl = $this->storefrontBaseUrl();
        $trackUrl = "{$storefrontUrl}/track/{$order->tracking_token}";
        $msg = "Your order {$order->order_number} is now out for delivery! Please have a valid 18+ ID ready. Track live: {$trackUrl}";

        return $this->queueSms($order->customer_phone, 'out_for_delivery', $msg, $order);
    }

    public function notifyCustomerReadyForPickup(Order $order): ?SmsLog
    {
        if (! $order->customer_phone) {
            return null;
        }

        $storefrontUrl = $this->storefrontBaseUrl();
        $trackUrl = "{$storefrontUrl}/track/{$order->tracking_token}";
        $stall = $order->delivery_address ?: $this->settings->getString('pickup_stall_location', 'our drop-off stall');
        $msg = "Your order {$order->order_number} is dropped off and ready for pickup at {$stall}. Please bring a valid 18+ ID. Track: {$trackUrl}";

        return $this->queueSms($order->customer_phone, 'ready_for_pickup', $msg, $order);
    }

    public function notifyCustomerOrderCancelled(Order $order, ?string $reason = null): ?SmsLog
    {
        if (! $order->customer_phone) {
            return null;
        }

        $suffix = $reason ? " Reason: {$reason}" : '';
        $msg = "Your order {$order->order_number} has been cancelled.{$suffix}";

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

<?php

namespace App\Modules\Notifications\Services;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Notifications\Models\AdminNotification;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Settings\Models\Location;

class AdminNotificationService
{
    public function __construct(
        private readonly WebPushService $webPush,
    ) {}

    public function notifyNewOrder(Order $order): AdminNotification
    {
        $fulfillmentLabel = match ($order->fulfillment_type ?? 'delivery') {
            'stall_pickup' => 'Stall Pickup',
            'meetup' => 'Meet-up',
            default => 'Delivery',
        };

        $needsProof = $order->payment_status === PaymentStatus::FOR_VERIFICATION->value;
        $type = $needsProof ? 'payment_proof' : 'new_order';
        $title = $needsProof
            ? "New Order + Payment Proof ({$order->order_number})"
            : "New Online Order ({$order->order_number})";

        $totalFormatted = '₱'.number_format((float) $order->total, 2);
        $customerName = $order->customer_name ?: 'Guest Customer';
        $body = $needsProof
            ? "{$customerName} placed a {$fulfillmentLabel} order for {$totalFormatted} and uploaded payment proof for verification."
            : "{$customerName} placed a {$fulfillmentLabel} order for {$totalFormatted}.";

        $notification = AdminNotification::query()->create([
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'severity' => $needsProof ? 'warn' : 'info',
            'route' => '/orders',
            'reference_type' => Order::class,
            'reference_id' => $order->id,
            'meta' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $customerName,
                'fulfillment_type' => $order->fulfillment_type ?? 'delivery',
                'total' => (float) $order->total,
                'payment_status' => $order->payment_status,
            ],
        ]);

        $pushTitle = $needsProof
            ? "New Order + Proof · {$totalFormatted}"
            : "New Order · {$totalFormatted}";

        $this->webPush->sendToAllAdmins([
            'title' => $pushTitle,
            'body' => "{$customerName} ({$fulfillmentLabel}) — {$order->order_number}",
            'url' => '/orders',
            'tag' => "aeron-order-{$order->id}",
            'data' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'url' => '/orders',
            ],
        ]);

        return $notification;
    }

    public function notifyCustomerCancelled(Order $order, ?string $reason = null): AdminNotification
    {
        $customerName = $order->customer_name ?: 'Customer';
        $reasonSuffix = $reason ? " Reason: {$reason}" : '';

        $notification = AdminNotification::query()->create([
            'type' => 'order_cancelled',
            'title' => "Order Cancelled ({$order->order_number})",
            'body' => "{$customerName} cancelled their online order before confirmation. Reserved stock was released.{$reasonSuffix}",
            'severity' => 'danger',
            'route' => '/orders',
            'reference_type' => Order::class,
            'reference_id' => $order->id,
            'meta' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $customerName,
            ],
        ]);

        $this->webPush->sendToAllAdmins([
            'title' => "Order Cancelled · {$order->order_number}",
            'body' => "{$customerName} cancelled before confirmation.{$reasonSuffix}",
            'url' => '/orders',
            'tag' => "aeron-cancel-{$order->id}",
            'data' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'url' => '/orders',
            ],
        ]);

        return $notification;
    }

    public function notifyLowStockIfNeeded(int $variantId, int $locationId): ?AdminNotification
    {
        $variant = ProductVariant::query()
            ->with('product:id,name,is_active')
            ->where('id', $variantId)
            ->where('is_active', true)
            ->first();

        if (! $variant || ! $variant->product || ! $variant->product->is_active) {
            return null;
        }

        $inventory = Inventory::query()
            ->where('variant_id', $variantId)
            ->where('location_id', $locationId)
            ->first();

        if (! $inventory || $inventory->on_hand > $variant->low_stock_threshold) {
            return null;
        }

        // Deduplicate: skip if an unread low_stock alert already exists for this variant in the last 12 hours
        $existing = AdminNotification::query()
            ->where('type', 'low_stock')
            ->where('reference_type', ProductVariant::class)
            ->where('reference_id', $variantId)
            ->whereNull('read_at')
            ->where('created_at', '>=', now()->subHours(12))
            ->exists();

        if ($existing) {
            return null;
        }

        $label = $variant->flavor && strtolower($variant->flavor) !== 'standard'
            ? "{$variant->product->name} — {$variant->flavor}"
            : $variant->product->name;

        $isOut = $inventory->on_hand <= 0;

        return AdminNotification::query()->create([
            'type' => 'low_stock',
            'title' => $isOut ? "Out of Stock: {$label}" : "Low Stock: {$label}",
            'body' => $isOut
                ? "On-hand stock reached 0 units (threshold: {$variant->low_stock_threshold}). Hidden from storefront until restocked."
                : "Only {$inventory->on_hand} unit(s) left on hand (threshold: {$variant->low_stock_threshold}).",
            'severity' => $isOut ? 'danger' : 'warn',
            'route' => '/inventory',
            'reference_type' => ProductVariant::class,
            'reference_id' => $variantId,
            'meta' => [
                'variant_id' => $variantId,
                'product_name' => $variant->product->name,
                'flavor' => $variant->flavor,
                'on_hand' => $inventory->on_hand,
                'threshold' => $variant->low_stock_threshold,
            ],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function getFeed(int $limit = 25): array
    {
        $locationId = Location::defaultId();

        $ordersAttention = Order::query()
            ->where('channel', 'online')
            ->where(function ($q): void {
                $q->where('status', OrderStatus::PLACED->value)
                    ->orWhere(function ($inner): void {
                        $inner->where('payment_status', PaymentStatus::FOR_VERIFICATION->value)
                            ->whereNotIn('status', [
                                OrderStatus::CANCELLED->value,
                                OrderStatus::FAILED_DELIVERY->value,
                            ]);
                    });
            })
            ->count();

        $lowStockCount = Inventory::query()
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($q) => $q
                ->whereNull('deleted_at')
                ->where('is_active', true)
                ->whereColumn('inventory.on_hand', '<=', 'product_variants.low_stock_threshold')
                ->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')->where('is_active', true)))
            ->count();

        $unreadCount = AdminNotification::query()->whereNull('read_at')->count();

        $items = AdminNotification::query()
            ->orderByDesc('id')
            ->limit($limit)
            ->get();

        return [
            'unread_count' => $unreadCount,
            'badges' => [
                'orders_attention' => $ordersAttention,
                'low_stock' => $lowStockCount,
            ],
            'data' => $items,
        ];
    }
}

<?php

namespace App\Modules\Orders\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Customers\Models\Customer;
use App\Modules\Orders\Actions\PlaceOnlineOrderAction;
use App\Modules\Orders\Actions\UpdateOrderStatusAction;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\SettingsService;
use App\Services\PublicUploadStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontController extends Controller
{
    public function catalog(Request $request): JsonResponse
    {
        $locationId = Location::defaultId();

        $categories = Category::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'description']);

        $products = Product::query()
            ->where('is_active', true)
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', $request->integer('category_id')))
            ->when($request->filled('search'), function ($q) use ($request): void {
                $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
                $q->where(function ($inner) use ($term): void {
                    $inner->whereRaw('LOWER(name) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(COALESCE(brand, \'\')) LIKE ?', [$term])
                        ->orWhereHas('variants', fn ($vq) => $vq->whereRaw('LOWER(flavor) LIKE ?', [$term]));
                });
            })
            ->with([
                'category:id,name,slug',
                'variants' => function ($q) use ($locationId): void {
                    $q->where('is_active', true)
                        ->whereHas('inventory', fn ($iq) => $iq->where('location_id', $locationId)->whereRaw('(on_hand - reserved) > 0'))
                        ->with(['inventory' => fn ($iq) => $iq->where('location_id', $locationId)])
                        ->orderBy('flavor');
                },
            ])
            ->orderBy('name')
            ->get()
            ->filter(fn (Product $product) => $product->variants->isNotEmpty())
            ->values();

        return response()->json([
            'categories' => $categories,
            'products' => $products,
        ]);
    }

    public function checkout(Request $request, PlaceOnlineOrderAction $placeOrder): JsonResponse
    {
        // Support items sent either as array (JSON) or JSON string (multipart/form-data with file upload)
        if (is_string($request->input('items'))) {
            $decoded = json_decode($request->input('items'), true);
            if (is_array($decoded)) {
                $request->merge(['items' => $decoded]);
            }
        }

        $data = $request->validate([
            'customer_name' => ['required', 'string', 'max:120'],
            'customer_phone' => ['required', 'string', 'max:32'],
            'birthdate_declared' => ['nullable', 'date', 'before:today'],
            'fulfillment_type' => ['sometimes', 'in:delivery,meetup,stall_pickup'],
            'delivery_address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'payment_method' => ['required', 'in:cod,pay_at_stall,gcash,bank_transfer'],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'proof_image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'sms_opt_in' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        $order = $placeOrder->execute(
            customerName: $data['customer_name'],
            customerPhone: $data['customer_phone'],
            birthdateDeclared: $data['birthdate_declared'] ?? null,
            deliveryAddress: $data['delivery_address'] ?? null,
            latitude: isset($data['latitude']) ? (float) $data['latitude'] : null,
            longitude: isset($data['longitude']) ? (float) $data['longitude'] : null,
            paymentMethod: $data['payment_method'],
            items: $data['items'],
            fulfillmentType: $data['fulfillment_type'] ?? 'delivery',
            smsOptIn: (bool) ($data['sms_opt_in'] ?? false),
            proofImage: $request->file('proof_image'),
            paymentReference: $data['payment_reference'] ?? null,
            notes: $data['notes'] ?? null,
        );

        return response()->json([
            'data' => $order,
            'tracking_token' => $order->tracking_token,
        ], 201);
    }

    public function trackByLookup(Request $request): JsonResponse
    {
        $data = $request->validate([
            'order_number' => ['required', 'string', 'max:40'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);

        $query = Order::query()
            ->where('order_number', strtoupper(trim($data['order_number'])))
            ->where('channel', 'online')
            ->with(['items', 'payments', 'statusHistory']);

        if (! empty($data['phone'])) {
            $query->where('customer_phone', Customer::normalizePhone($data['phone']));
        }

        $order = $query->first();

        if (! $order) {
            return response()->json(['message' => 'Order not found. Please double-check your order number.'], 404);
        }

        return response()->json(['data' => $this->formatTrackingPayload($order)]);
    }

    public function trackByToken(string $trackingToken): JsonResponse
    {
        $order = Order::query()
            ->where('tracking_token', $trackingToken)
            ->where('channel', 'online')
            ->with(['items', 'payments', 'statusHistory'])
            ->first();

        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        return response()->json(['data' => $this->formatTrackingPayload($order)]);
    }

    public function cancelByToken(
        Request $request,
        string $trackingToken,
        UpdateOrderStatusAction $updateOrderStatus,
    ): JsonResponse {
        $order = Order::query()
            ->where('tracking_token', $trackingToken)
            ->where('channel', 'online')
            ->firstOrFail();

        if ($order->status !== OrderStatus::PLACED->value) {
            return response()->json([
                'message' => 'Orders can only be self-cancelled before the store confirms them.',
            ], 422);
        }

        $reason = $request->string('reason', 'Cancelled by customer')->toString();

        $cancelled = $updateOrderStatus->execute(
            order: $order,
            newStatus: OrderStatus::CANCELLED,
            note: $reason,
            initiatedByCustomer: true,
        );

        return response()->json(['data' => $this->formatTrackingPayload($cancelled)]);
    }

    public function deliveryLocation(string $trackingToken): JsonResponse
    {
        $order = Order::query()
            ->where('tracking_token', $trackingToken)
            ->where('channel', 'online')
            ->firstOrFail();

        $latest = null;
        if (in_array($order->status, [OrderStatus::CONFIRMED->value, OrderStatus::OUT_FOR_DELIVERY->value], true)) {
            $latest = $order->deliveryLocations()->first();
        }

        return response()->json([
            'order_status' => $order->status,
            'destination' => [
                'latitude' => $order->latitude,
                'longitude' => $order->longitude,
                'address' => $order->delivery_address,
            ],
            'rider' => $latest ? [
                'latitude' => $latest->latitude,
                'longitude' => $latest->longitude,
                'accuracy' => $latest->accuracy,
                'recorded_at' => $latest->recorded_at?->toIso8601String(),
            ] : null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatTrackingPayload(Order $order): array
    {
        $latestPing = in_array($order->status, [OrderStatus::CONFIRMED->value, OrderStatus::OUT_FOR_DELIVERY->value], true)
            ? $order->deliveryLocations()->first()
            : null;
        $settings = app(SettingsService::class);
        $rawStallImage = trim($settings->getString('pickup_stall_image', '/stall/dropline-stall-10.jpg'));
        $resolvedStallImage = ($rawStallImage === '' || $rawStallImage === '/storage/stall/dropline-stall-10.jpg')
            ? '/stall/dropline-stall-10.jpg'
            : (PublicUploadStorage::url($rawStallImage) ?? $rawStallImage);

        $stallInfo = ($order->fulfillment_type ?? 'delivery') === 'stall_pickup'
            ? [
                'name' => $settings->getString('pickup_stall_name', 'Dropline Stall #10 Mabini Shopping Center'),
                'address' => $settings->getString('pickup_stall_location', 'Olympian Lifestyle Center, 5 Upper Mabini St, Baguio, 2600 Benguet'),
                'latitude' => $settings->getDecimal('pickup_stall_lat', 16.41409),
                'longitude' => $settings->getDecimal('pickup_stall_lng', 120.59646),
                'image_url' => $resolvedStallImage,
            ]
            : null;

        return [
            'order_number' => $order->order_number,
            'tracking_token' => $order->tracking_token,
            'fulfillment_type' => $order->fulfillment_type ?? 'delivery',
            'pickup_stall' => $stallInfo,
            'status' => $order->status,
            'payment_status' => $order->payment_status,
            'customer_name' => $order->customer_name,
            'customer_phone' => $order->customer_phone,
            'delivery_address' => $order->delivery_address,
            'latitude' => $order->latitude,
            'longitude' => $order->longitude,
            'subtotal' => $order->subtotal,
            'discount' => $order->discount,
            'delivery_fee' => $order->delivery_fee,
            'total' => $order->total,
            'can_cancel' => $order->status === OrderStatus::PLACED->value,
            'cancellation_reason' => $order->cancellation_reason,
            'created_at' => $order->created_at?->toIso8601String(),
            'items' => $order->items,
            'payments' => $order->payments,
            'status_history' => $order->statusHistory,
            'rider_location' => $latestPing ? [
                'latitude' => $latestPing->latitude,
                'longitude' => $latestPing->longitude,
                'accuracy' => $latestPing->accuracy,
                'recorded_at' => $latestPing->recorded_at?->toIso8601String(),
            ] : null,
        ];
    }
}

<?php

namespace App\Modules\Orders\Actions;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Customers\Actions\FindOrCreateCustomerAction;
use App\Modules\Customers\Models\Customer;
use App\Modules\Inventory\Actions\ReserveStockAction;
use App\Modules\Notifications\Services\AdminNotificationService;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Enums\PaymentStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderItem;
use App\Modules\Orders\Models\OrderStatusHistory;
use App\Modules\Orders\Models\Payment;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\SettingsService;
use App\Services\PublicUploadStorage;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlaceOnlineOrderAction
{
    public function __construct(
        private readonly SettingsService $settings,
        private readonly FindOrCreateCustomerAction $findOrCreateCustomer,
        private readonly ReserveStockAction $reserveStock,
        private readonly SmsNotificationService $smsService,
        private readonly AdminNotificationService $adminNotifications,
    ) {}

    /**
     * @param  list<array{variant_id: int, quantity: int}>  $items
     */
    public function execute(
        string $customerName,
        string $customerPhone,
        ?string $birthdateDeclared,
        ?string $deliveryAddress,
        ?float $latitude,
        ?float $longitude,
        string $paymentMethod,
        array $items,
        string $fulfillmentType = 'delivery',
        bool $smsOptIn = false,
        ?UploadedFile $proofImage = null,
        ?string $paymentReference = null,
        ?string $notes = null,
    ): Order {
        // 1. Optional DOB age check (RA 11900 - 18+ gate + ID verification at handoff)
        if ($birthdateDeclared !== null && trim($birthdateDeclared) !== '') {
            $dob = Carbon::parse($birthdateDeclared);
            if ($dob->age < 18) {
                throw ValidationException::withMessages([
                    'birthdate_declared' => ['Customers must be at least 18 years old to place an order (RA 11900).'],
                ]);
            }
        } else {
            $birthdateDeclared = null;
        }

        // 2. Check blocklist by phone
        $normalizedPhone = Customer::normalizePhone($customerPhone);
        $existingCustomer = Customer::query()->where('phone', $normalizedPhone)->first();
        if ($existingCustomer && $existingCustomer->is_blocked) {
            throw ValidationException::withMessages([
                'customer_phone' => ['Unable to place order with this phone number. Please contact the store.'],
            ]);
        }

        // 2b. Enforce enabled fulfillment options from Store Settings
        $fulfillmentEnabled = match ($fulfillmentType) {
            'delivery' => $this->settings->getBool('enable_delivery', true),
            'meetup' => $this->settings->getBool('enable_meetup', true),
            'stall_pickup' => $this->settings->getBool('enable_stall_dropoff', true),
            default => false,
        };
        if (! $fulfillmentEnabled) {
            $label = match ($fulfillmentType) {
                'delivery' => 'Door-to-door delivery',
                'meetup' => 'Meet-up',
                'stall_pickup' => 'Stall drop-off',
                default => 'This fulfillment option',
            };
            throw ValidationException::withMessages([
                'fulfillment_type' => ["{$label} is currently unavailable. Please choose another available option."],
            ]);
        }

        // 3. Payment proof requirement for online transfers (GCash / Maya / Bank)
        $isPayOnHandoff = in_array($paymentMethod, ['cod', 'pay_at_stall'], true);
        if (! $isPayOnHandoff && ! $proofImage) {
            throw ValidationException::withMessages([
                'proof_image' => ['Please upload a screenshot of your payment proof for GCash or Bank Transfer.'],
            ]);
        }

        // Resolve address & coordinates for stall pickup
        $resolvedAddress = trim((string) $deliveryAddress);
        $resolvedLat = $latitude;
        $resolvedLng = $longitude;
        if ($fulfillmentType === 'stall_pickup') {
            $stallName = $this->settings->getString('pickup_stall_name', 'Dropline Stall #10 Mabini Shopping Center');
            $stallLocation = $this->settings->getString('pickup_stall_location', 'Olympian Lifestyle Center, 5 Upper Mabini St, Baguio, 2600 Benguet');
            $fullStall = "{$stallName} — {$stallLocation}";
            $resolvedAddress = $resolvedAddress !== ''
                ? "{$fullStall} ({$resolvedAddress})"
                : $fullStall;
            $resolvedLat = $this->settings->getDecimal('pickup_stall_lat', 16.41409);
            $resolvedLng = $this->settings->getDecimal('pickup_stall_lng', 120.59646);
        } elseif ($resolvedAddress === '') {
            throw ValidationException::withMessages([
                'delivery_address' => ['Please provide your delivery address or meet-up landmark.'],
            ]);
        }

        // 4. Configurable limits
        $maxQtyPerItem = $this->settings->getInt('max_qty_per_item', 10);
        $minOrderAmount = $this->settings->getDecimal('min_order_amount', 300.0);
        $deliveryFeeSetting = $this->settings->getDecimal('delivery_fee', 60.0);
        $freeDeliveryThreshold = $this->settings->getDecimal('free_delivery_threshold', 1500.0);
        $locationId = Location::defaultId();

        // Consolidate duplicate variant_ids
        $consolidated = [];
        foreach ($items as $item) {
            $vid = (int) $item['variant_id'];
            $consolidated[$vid] = ($consolidated[$vid] ?? 0) + (int) $item['quantity'];
        }

        foreach ($consolidated as $vid => $qty) {
            if ($qty > $maxQtyPerItem) {
                throw ValidationException::withMessages([
                    'items' => ["Maximum quantity per item is {$maxQtyPerItem}."],
                ]);
            }
        }

        $proofPath = $proofImage ? PublicUploadStorage::store($proofImage, 'payment-proofs') : null;

        $order = DB::transaction(function () use (
            $customerName,
            $normalizedPhone,
            $birthdateDeclared,
            $resolvedAddress,
            $resolvedLat,
            $resolvedLng,
            $paymentMethod,
            $isPayOnHandoff,
            $fulfillmentType,
            $consolidated,
            $smsOptIn,
            $proofPath,
            $paymentReference,
            $notes,
            $minOrderAmount,
            $deliveryFeeSetting,
            $freeDeliveryThreshold,
            $locationId
        ): Order {
            $customer = $this->findOrCreateCustomer->execute($normalizedPhone, $customerName, $smsOptIn);

            $subtotal = 0.0;
            $prepared = [];

            foreach ($consolidated as $variantId => $qty) {
                $variant = ProductVariant::query()
                    ->with('product')
                    ->where('is_active', true)
                    ->whereHas('product', fn ($q) => $q->where('is_active', true))
                    ->find($variantId);

                if (! $variant) {
                    throw ValidationException::withMessages([
                        'items' => ["Product variant #{$variantId} is no longer available."],
                    ]);
                }

                // Lock and reserve stock immediately
                $this->reserveStock->execute($variant->id, $qty, $locationId);

                $lineTotal = round((float) $variant->price * $qty, 2);
                $subtotal += $lineTotal;

                $prepared[] = [
                    'variant' => $variant,
                    'quantity' => $qty,
                    'line_total' => $lineTotal,
                ];
            }

            $subtotal = round($subtotal, 2);
            if ($subtotal < $minOrderAmount) {
                throw ValidationException::withMessages([
                    'items' => ['Minimum order amount is PHP '.number_format($minOrderAmount, 2).'.'],
                ]);
            }

            $deliveryFee = ($fulfillmentType !== 'delivery' || ($freeDeliveryThreshold > 0 && $subtotal >= $freeDeliveryThreshold))
                ? 0.0
                : $deliveryFeeSetting;
            $total = round($subtotal + $deliveryFee, 2);
            $paymentStatus = $isPayOnHandoff
                ? PaymentStatus::UNPAID->value
                : PaymentStatus::FOR_VERIFICATION->value;

            $order = Order::query()->create([
                'order_number' => 'ORD-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4)),
                'tracking_token' => Str::random(32),
                'channel' => 'online',
                'fulfillment_type' => $fulfillmentType,
                'location_id' => $locationId,
                'customer_id' => $customer->id,
                'customer_name' => trim($customerName),
                'customer_phone' => $normalizedPhone,
                'birthdate_declared' => $birthdateDeclared,
                'delivery_address' => $resolvedAddress,
                'latitude' => $resolvedLat,
                'longitude' => $resolvedLng,
                'status' => OrderStatus::PLACED->value,
                'payment_status' => $paymentStatus,
                'subtotal' => $subtotal,
                'discount' => 0,
                'delivery_fee' => $deliveryFee,
                'total' => $total,
                'notes' => $notes,
            ]);

            foreach ($prepared as $line) {
                /** @var ProductVariant $v */
                $v = $line['variant'];
                OrderItem::query()->create([
                    'order_id' => $order->id,
                    'variant_id' => $v->id,
                    'product_name_snapshot' => $v->product->name,
                    'flavor_snapshot' => $v->flavor,
                    'sku_snapshot' => $v->sku,
                    'unit_price' => $v->price,
                    'unit_cost' => $v->cost_price,
                    'quantity' => $line['quantity'],
                    'line_total' => $line['line_total'],
                ]);
            }

            Payment::query()->create([
                'order_id' => $order->id,
                'method' => $paymentMethod,
                'amount' => $total,
                'reference_number' => $paymentReference,
                'proof_image_path' => $proofPath,
                'status' => $isPayOnHandoff ? 'pending' : PaymentStatus::FOR_VERIFICATION->value,
            ]);

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => null,
                'to_status' => OrderStatus::PLACED->value,
                'note' => 'Order placed online; stock reserved.',
                'created_at' => now(),
            ]);

            return $order->load(['items', 'payments', 'statusHistory']);
        });

        // Notify owner via SMS queue + in-app notification bell
        $this->smsService->notifyOwnerNewOrder($order);
        $this->adminNotifications->notifyNewOrder($order);

        return $order;
    }
}

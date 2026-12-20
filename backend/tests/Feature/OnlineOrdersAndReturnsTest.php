<?php

use App\Models\User;
use App\Modules\Customers\Models\Customer;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

function createProductWithStock($test, int $stock = 10, float $price = 400, float $cost = 200, bool $isDevice = true): array
{
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);

    $cat = $test->postJson('/api/v1/admin/categories', ['name' => 'Devices '.uniqid()])->assertCreated()->json('data');
    $product = $test->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'PodPro Kit',
        'is_device' => $isDevice,
        'variants' => [
            ['flavor' => 'Matte Black', 'price' => $price, 'cost_price' => $cost],
            ['flavor' => 'Silver (Zero Stock)', 'price' => $price, 'cost_price' => $cost],
        ],
    ])->assertCreated()->json('data');

    $inStockVariant = $product['variants'][0];
    $zeroStockVariant = $product['variants'][1];

    if ($stock > 0) {
        $test->postJson('/api/v1/admin/inventory/adjust', [
            'variant_id' => $inStockVariant['id'],
            'quantity' => $stock,
            'reason' => 'Seed stock',
        ])->assertCreated();
    }

    return [$inStockVariant, $zeroStockVariant, $owner];
}

it('hides out-of-stock variants on storefront and runs full guest checkout, delivery tracking, ID check, return, and profit reports', function (): void {
    Storage::fake('public');
    [$variant, $zeroVariant, $owner] = createProductWithStock($this, stock: 5, price: 500, cost: 250);

    // Public catalog hides zero-stock variant
    $catalog = $this->getJson('/api/v1/storefront/catalog')->assertOk()->json();
    expect($catalog['products'])->toHaveCount(1);
    expect($catalog['products'][0]['variants'])->toHaveCount(1);
    expect($catalog['products'][0]['variants'][0]['id'])->toBe($variant['id']);

    // Underage (<18) checkout is rejected
    $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Minor Test',
        'customer_phone' => '09171112222',
        'birthdate_declared' => now()->subYears(16)->toDateString(),
        'delivery_address' => '123 Street',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertUnprocessable()->assertJsonValidationErrors(['birthdate_declared']);

    // Valid guest checkout without birthday input + GCash proof screenshot (2 x 500 = 1000 < 1500 => +60 delivery fee = 1060)
    $proof = UploadedFile::fake()->image('gcash.jpg', 300, 300);
    $placed = $this->post('/api/v1/storefront/checkout', [
        'customer_name' => 'Maria Santos',
        'customer_phone' => '+63 917 888 9999',
        'delivery_address' => 'Makati Ave',
        'latitude' => 14.5547,
        'longitude' => 121.0244,
        'payment_method' => 'gcash',
        'payment_reference' => 'GC-123456',
        'proof_image' => $proof,
        'sms_opt_in' => true,
        'items' => json_encode([['variant_id' => $variant['id'], 'quantity' => 2]]),
    ], ['Accept' => 'application/json'])->assertCreated()->json('data');

    expect((float) $placed['subtotal'])->toBe(1000.0);
    expect((float) $placed['delivery_fee'])->toBe(60.0);
    expect((float) $placed['total'])->toBe(1060.0);
    expect($placed['payment_status'])->toBe('for_verification');

    // Owner new-order SMS is disabled by default (replaced by PWA push + in-app notification)
    $this->assertDatabaseMissing('sms_logs', ['trigger_type' => 'new_order_owner']);
    $this->assertDatabaseHas('admin_notifications', ['type' => 'payment_proof', 'reference_id' => $placed['id']]);

    // Stock reserved: on_hand=5, reserved=2, available=3
    Sanctum::actingAs($owner);
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 5)
        ->assertJsonPath('data.0.reserved', 2)
        ->assertJsonPath('data.0.available', 3);

    // Owner verifies payment proof
    $paymentId = $placed['payments'][0]['id'];
    $this->postJson("/api/v1/admin/payments/{$paymentId}/verify", ['approved' => true])
        ->assertOk()
        ->assertJsonPath('data.status', 'paid');

    // Confirm order -> commits reserved stock (on_hand=3, reserved=0)
    $orderId = $placed['id'];
    $this->postJson("/api/v1/admin/orders/{$orderId}/status", ['status' => 'confirmed'])
        ->assertOk()
        ->assertJsonPath('data.status', 'confirmed');

    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 3)
        ->assertJsonPath('data.0.reserved', 0);

    // Out for delivery -> triggers customer SMS + allows live GPS ping
    $this->postJson("/api/v1/admin/orders/{$orderId}/status", ['status' => 'out_for_delivery'])
        ->assertOk();
    $this->assertDatabaseHas('sms_logs', ['trigger_type' => 'out_for_delivery']);

    $this->postJson("/api/v1/admin/orders/{$orderId}/location", [
        'latitude' => 14.5600,
        'longitude' => 121.0200,
        'accuracy' => 12,
    ])->assertCreated();

    // Customer tracking sees live rider ping
    $token = $placed['tracking_token'];
    $this->getJson("/api/v1/storefront/orders/{$token}/location")
        ->assertOk()
        ->assertJsonPath('rider.latitude', 14.56);

    // Deliver without ID verification fails
    $this->postJson("/api/v1/admin/orders/{$orderId}/status", [
        'status' => 'delivered',
        'id_verified' => false,
    ])->assertUnprocessable();

    // Deliver WITH ID verification succeeds & purges GPS pings for privacy
    $this->postJson("/api/v1/admin/orders/{$orderId}/status", [
        'status' => 'delivered',
        'id_verified' => true,
    ])->assertOk()->assertJsonPath('data.status', 'delivered');

    $this->assertDatabaseCount('delivery_locations', 0);

    // Defective device return: 1 unit damaged write-off + zero-price replacement (deducts 1 unit => on_hand 2)
    $orderItemId = $placed['items'][0]['id'];
    $this->postJson("/api/v1/admin/orders/{$orderId}/returns", [
        'reason' => 'Auto-firing defect',
        'issue_replacement' => true,
        'items' => [
            ['order_item_id' => $orderItemId, 'quantity' => 1, 'disposition' => 'damaged'],
        ],
    ])->assertCreated()
        ->assertJsonPath('data.replacement_order.total', '0.00');

    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 2);

    // Sales & gross profit report: net_sales = 1000, cogs = 500, gross_profit = 500 (replacement order excluded from revenue!)
    $report = $this->getJson('/api/v1/admin/reports/sales-profit?period=daily')
        ->assertOk()
        ->json('data.totals');

    expect((float) $report['net_sales'])->toBe(1000.0);
    expect((float) $report['cogs'])->toBe(500.0);
    expect((float) $report['gross_profit'])->toBe(500.0);
});

it('allows guest self-cancellation while placed and blocks blacklisted phone numbers', function (): void {
    [$variant, , $owner] = createProductWithStock($this, stock: 5, price: 400, cost: 200);

    $placed = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Prank Buyer',
        'customer_phone' => '09170009999',
        'birthdate_declared' => '1995-01-01',
        'delivery_address' => 'Test Addr',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 2]],
    ])->assertCreated()->json('data');

    // Customer self-cancels while placed -> releases reservation back to 0
    $this->postJson("/api/v1/storefront/orders/{$placed['tracking_token']}/cancel", [
        'reason' => 'Changed mind',
    ])->assertOk()->assertJsonPath('data.status', 'cancelled');

    Sanctum::actingAs($owner);
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.reserved', 0)
        ->assertJsonPath('data.0.available', 5);

    // Owner blocks the phone number
    $customer = Customer::query()->where('phone', '09170009999')->firstOrFail();
    $this->postJson("/api/v1/admin/customers/{$customer->id}/block", [
        'reason' => 'Repeated bogus orders',
    ])->assertOk();

    // Blocked customer can no longer check out
    $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Prank Buyer',
        'customer_phone' => '09170009999',
        'birthdate_declared' => '1995-01-01',
        'delivery_address' => 'Test Addr',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertUnprocessable()->assertJsonValidationErrors(['customer_phone']);

    // Owner deletes the customer record while preserving historical order records
    Sanctum::actingAs($owner);
    $this->deleteJson("/api/v1/admin/customers/{$customer->id}")->assertOk();
    $this->assertDatabaseMissing('customers', ['id' => $customer->id]);
    $this->assertDatabaseHas('orders', ['id' => $placed['id'], 'customer_id' => null]);
});

it('deletes orders cleanly and releases reserved or in-flight stock', function (): void {
    [$variant, , $owner] = createProductWithStock($this, stock: 5, price: 400, cost: 200);

    // 1) Delete a placed order -> releases reserved stock
    $placed = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Delete Placed',
        'customer_phone' => '09171110001',
        'birthdate_declared' => '1995-01-01',
        'delivery_address' => 'Session Rd, Baguio City',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 2]],
    ])->assertCreated()->json('data');

    Sanctum::actingAs($owner);
    $this->deleteJson("/api/v1/admin/orders/{$placed['id']}")->assertOk();
    $this->assertDatabaseMissing('orders', ['id' => $placed['id']]);
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 5)
        ->assertJsonPath('data.0.reserved', 0)
        ->assertJsonPath('data.0.available', 5);

    // 2) Delete a confirmed order -> restocks committed units
    $confirmed = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Delete Confirmed',
        'customer_phone' => '09171110002',
        'birthdate_declared' => '1995-01-01',
        'delivery_address' => 'Burnham Park, Baguio City',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 2]],
    ])->assertCreated()->json('data');

    Sanctum::actingAs($owner);
    $this->postJson("/api/v1/admin/orders/{$confirmed['id']}/status", ['status' => 'confirmed'])->assertOk();
    $this->deleteJson("/api/v1/admin/orders/{$confirmed['id']}")->assertOk();
    $this->assertDatabaseMissing('orders', ['id' => $confirmed['id']]);
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 5)
        ->assertJsonPath('data.0.available', 5);

    // 3) Delete an SMS notification log
    $directSms = $this->postJson('/api/v1/admin/sms/send-direct', [
        'phone' => '09171110002',
        'message' => 'Test SMS log for deletion',
    ])->assertCreated()->json('data');
    $this->deleteJson("/api/v1/admin/sms/logs/{$directSms['id']}")->assertOk();
    $this->assertDatabaseMissing('sms_logs', ['id' => $directSms['id']]);
});

it('supports stall drop-off (pay at stall or online), free meet-up, ready_for_pickup, and waiving delivery fees', function (): void {
    [$variant, , $owner] = createProductWithStock($this, stock: 10, price: 400, cost: 200);

    // 1. Stall drop-off with Pay at Stall (no proof image required, ₱0 fee, optional address auto-filled from setting)
    $stallOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Stall Buyer',
        'customer_phone' => '09172223333',
        'birthdate_declared' => '1999-03-10',
        'fulfillment_type' => 'stall_pickup',
        'delivery_address' => 'Around 4PM',
        'payment_method' => 'pay_at_stall',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated()->json('data');

    expect($stallOrder['fulfillment_type'])->toBe('stall_pickup');
    expect((float) $stallOrder['delivery_fee'])->toBe(0.0);
    expect((float) $stallOrder['total'])->toBe(400.0);
    expect($stallOrder['payments'][0]['method'])->toBe('pay_at_stall');

    Sanctum::actingAs($owner);
    $this->postJson("/api/v1/admin/orders/{$stallOrder['id']}/status", ['status' => 'confirmed'])->assertOk();
    $this->postJson("/api/v1/admin/orders/{$stallOrder['id']}/status", ['status' => 'ready_for_pickup'])
        ->assertOk()
        ->assertJsonPath('data.status', 'ready_for_pickup');
    $this->assertDatabaseHas('sms_logs', ['trigger_type' => 'ready_for_pickup']);

    // Mark picked up with 18+ ID -> marks pay_at_stall payment as paid
    $this->postJson("/api/v1/admin/orders/{$stallOrder['id']}/status", [
        'status' => 'delivered',
        'id_verified' => true,
    ])->assertOk()
        ->assertJsonPath('data.status', 'delivered')
        ->assertJsonPath('data.payment_status', 'paid');

    // 2. Meet-up order has ₱0 delivery fee
    $meetupOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Meetup Buyer',
        'customer_phone' => '09172224444',
        'birthdate_declared' => '1999-03-10',
        'fulfillment_type' => 'meetup',
        'delivery_address' => 'Session Road around 1:30 PM',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated()->json('data');

    expect($meetupOrder['fulfillment_type'])->toBe('meetup');
    expect((float) $meetupOrder['delivery_fee'])->toBe(0.0);

    // 3. Standard delivery order gets ₱60 fee, then admin waives it to ₱0
    $deliveryOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Route Buyer',
        'customer_phone' => '09172225555',
        'birthdate_declared' => '1999-03-10',
        'fulfillment_type' => 'delivery',
        'delivery_address' => 'Bakakeng, Baguio City',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated()->json('data');

    expect((float) $deliveryOrder['delivery_fee'])->toBe(60.0);
    expect((float) $deliveryOrder['total'])->toBe(460.0);

    Sanctum::actingAs($owner);
    $waived = $this->postJson("/api/v1/admin/orders/{$deliveryOrder['id']}/waive-delivery-fee")
        ->assertOk()
        ->json('data');

    expect((float) $waived['delivery_fee'])->toBe(0.0);
    expect((float) $waived['total'])->toBe(400.0);
    expect((float) $waived['payments'][0]['amount'])->toBe(400.0);
});

it('allows admin to disable delivery, meet-up, or stall drop-off and blocks disabled checkout options', function (): void {
    [$variant, , $owner] = createProductWithStock($this, stock: 10, price: 400, cost: 200);

    Sanctum::actingAs($owner);
    $this->putJson('/api/v1/admin/settings', [
        'settings' => [
            'enable_delivery' => false,
            'enable_meetup' => false,
            'enable_stall_dropoff' => true,
        ],
    ])->assertOk()
        ->assertJsonPath('settings.enable_delivery', false)
        ->assertJsonPath('settings.enable_meetup', false)
        ->assertJsonPath('settings.enable_stall_dropoff', true);

    // Public storefront settings expose the toggles
    $this->getJson('/api/v1/storefront/settings')
        ->assertOk()
        ->assertJsonPath('settings.enable_delivery', false)
        ->assertJsonPath('settings.enable_meetup', false)
        ->assertJsonPath('settings.enable_stall_dropoff', true);

    // Disabled delivery is rejected
    $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Rainy Day Buyer',
        'customer_phone' => '09172226666',
        'fulfillment_type' => 'delivery',
        'delivery_address' => 'Session Road, Baguio',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['fulfillment_type']);

    // Disabled meet-up is rejected
    $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Meetup Blocked Buyer',
        'customer_phone' => '09172227777',
        'fulfillment_type' => 'meetup',
        'delivery_address' => 'Burnham Park',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['fulfillment_type']);

    // Enabled stall drop-off still succeeds
    $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Stall Allowed Buyer',
        'customer_phone' => '09172228888',
        'fulfillment_type' => 'stall_pickup',
        'payment_method' => 'pay_at_stall',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated();
});

it('sends URL-free 1-segment SMS with order number and prevents duplicate sends', function (): void {
    [$variant, , $owner] = createProductWithStock($this, stock: 10, price: 400, cost: 200);

    // 1. Meet-up order -> out_for_delivery SMS has order number, no http/https links, under 160 chars
    $meetupOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Smart Buyer',
        'customer_phone' => '09612158758',
        'fulfillment_type' => 'meetup',
        'delivery_address' => 'Session Road',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated()->json('data');

    Sanctum::actingAs($owner);
    $this->postJson("/api/v1/admin/orders/{$meetupOrder['id']}/status", ['status' => 'confirmed'])->assertOk();
    $this->postJson("/api/v1/admin/orders/{$meetupOrder['id']}/status", ['status' => 'out_for_delivery'])->assertOk();

    $meetupSms = \App\Modules\Notifications\Models\SmsLog::query()
        ->where('recipient_phone', '09612158758')
        ->where('trigger_type', 'out_for_delivery')
        ->firstOrFail();

    expect($meetupSms->message)->toContain($meetupOrder['order_number']);
    expect($meetupSms->message)->toContain('Track Order');
    expect($meetupSms->message)->not->toContain('http://');
    expect($meetupSms->message)->not->toContain('https://');
    expect(strlen($meetupSms->message))->toBeLessThanOrEqual(160);

    // 2. Duplicate SMS guard prevents double-sending the same order status or identical direct SMS
    $smsService = app(\App\Modules\Notifications\Services\SmsNotificationService::class);
    $orderModel = \App\Modules\Orders\Models\Order::query()->findOrFail($meetupOrder['id']);
    $smsService->notifyCustomerOutForDelivery($orderModel);

    expect(\App\Modules\Notifications\Models\SmsLog::query()
        ->where('recipient_phone', '09612158758')
        ->where('trigger_type', 'out_for_delivery')
        ->count())->toBe(1);

    // Direct SMS deduplication within 60 seconds
    $this->postJson('/api/v1/admin/sms/send-direct', [
        'phone' => '09612158758',
        'message' => 'Hello from AERON Baguio',
    ])->assertCreated();
    $this->postJson('/api/v1/admin/sms/send-direct', [
        'phone' => '09612158758',
        'message' => 'Hello from AERON Baguio',
    ])->assertCreated();

    expect(\App\Modules\Notifications\Models\SmsLog::query()
        ->where('recipient_phone', '09612158758')
        ->where('trigger_type', 'direct_message')
        ->count())->toBe(1);

    // 3. Stall drop-off -> ready_for_pickup SMS has order number, no URLs, under 160 chars
    $stallOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Stall Smart Buyer',
        'customer_phone' => '09619998888',
        'fulfillment_type' => 'stall_pickup',
        'payment_method' => 'pay_at_stall',
        'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
    ])->assertCreated()->json('data');

    Sanctum::actingAs($owner);
    $this->postJson("/api/v1/admin/orders/{$stallOrder['id']}/status", ['status' => 'confirmed'])->assertOk();
    $this->postJson("/api/v1/admin/orders/{$stallOrder['id']}/status", ['status' => 'ready_for_pickup'])->assertOk();

    $pickupSms = \App\Modules\Notifications\Models\SmsLog::query()
        ->where('recipient_phone', '09619998888')
        ->where('trigger_type', 'ready_for_pickup')
        ->firstOrFail();

    expect($pickupSms->message)->toContain($stallOrder['order_number']);
    expect($pickupSms->message)->toContain('Track Order');
    expect($pickupSms->message)->not->toContain('http://');
    expect($pickupSms->message)->not->toContain('https://');
    expect(strlen($pickupSms->message))->toBeLessThanOrEqual(160);
});

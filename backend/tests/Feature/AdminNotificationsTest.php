<?php

use App\Models\User;
use App\Modules\Notifications\Models\AdminNotification;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

it('creates in-app notifications for new orders, payment proofs, cancellations, and low stock, and computes live sidebar badges', function (): void {
    Storage::fake('public');
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);

    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'Pods '.uniqid()])->assertCreated()->json('data');
    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Aeron Pod',
        'variants' => [
            ['flavor' => 'Mango Ice', 'price' => 350, 'cost_price' => 180, 'low_stock_threshold' => 5],
        ],
    ])->assertCreated()->json('data');
    $variantId = $product['variants'][0]['id'];

    // Seed 6 units (above threshold 5)
    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $variantId,
        'quantity' => 6,
        'reason' => 'Initial stock',
    ])->assertCreated();

    // Guest places GCash order with proof -> creates payment_proof notification & increments orders_attention badge
    $proof = UploadedFile::fake()->image('gcash-proof.jpg', 200, 200);
    $order = $this->post('/api/v1/storefront/checkout', [
        'customer_name' => 'Alex Reyes',
        'customer_phone' => '09175551234',
        'delivery_address' => 'Session Road, Baguio City',
        'payment_method' => 'gcash',
        'proof_image' => $proof,
        'items' => json_encode([['variant_id' => $variantId, 'quantity' => 2]]),
    ], ['Accept' => 'application/json'])->assertCreated()->json('data');

    Sanctum::actingAs($owner);
    $feed = $this->getJson('/api/v1/admin/notifications')->assertOk()->json();
    expect($feed['unread_count'])->toBe(1);
    expect($feed['badges']['orders_attention'])->toBe(1);
    expect($feed['badges']['low_stock'])->toBe(0);
    expect($feed['data'][0]['type'])->toBe('payment_proof');
    expect($feed['data'][0]['meta']['order_id'])->toBe($order['id']);

    // Mark notification read
    $notifId = $feed['data'][0]['id'];
    $this->postJson("/api/v1/admin/notifications/{$notifId}/read")->assertOk();
    $this->getJson('/api/v1/admin/notifications')
        ->assertOk()
        ->assertJsonPath('unread_count', 0);

    // Approve payment & confirm order -> commits 2 units (on_hand drops from 6 to 4 <= threshold 5)
    // -> triggers low_stock notification & clears orders_attention badge!
    $paymentId = $order['payments'][0]['id'];
    $this->postJson("/api/v1/admin/payments/{$paymentId}/verify", ['approved' => true])->assertOk();
    $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'confirmed'])->assertOk();

    $feedAfter = $this->getJson('/api/v1/admin/notifications')->assertOk()->json();
    expect($feedAfter['badges']['orders_attention'])->toBe(0);
    expect($feedAfter['badges']['low_stock'])->toBe(1);
    expect($feedAfter['unread_count'])->toBe(1);
    expect($feedAfter['data'][0]['type'])->toBe('low_stock');

    // Guest places another COD order then self-cancels -> creates new_order + order_cancelled
    $codOrder = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Jamie Cruz',
        'customer_phone' => '09175559876',
        'delivery_address' => 'Burnham Park, Baguio City',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variantId, 'quantity' => 1]],
    ])->assertCreated()->json('data');

    $this->postJson("/api/v1/storefront/orders/{$codOrder['tracking_token']}/cancel", [
        'reason' => 'Ordered wrong flavor',
    ])->assertOk();

    Sanctum::actingAs($owner);
    $feedCancel = $this->getJson('/api/v1/admin/notifications')->assertOk()->json();
    expect($feedCancel['data'][0]['type'])->toBe('order_cancelled');
    expect($feedCancel['badges']['orders_attention'])->toBe(0);

    // Mark all read & clear read
    $this->postJson('/api/v1/admin/notifications/read-all')->assertOk();
    expect(AdminNotification::query()->whereNull('read_at')->count())->toBe(0);

    $this->deleteJson('/api/v1/admin/notifications/clear-read')->assertOk();
    expect(AdminNotification::query()->count())->toBe(0);
});

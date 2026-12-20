<?php

use App\Models\User;
use App\Modules\Notifications\Services\WebPushService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    config()->set('services.webpush.public_key', 'BD-ue66fVCad0rp7Ct14YYAx_rB20ySBePY7oej36ib0uHjG9y3_ehhYu8IUwrD5zaGMS-xVD21UarEUtv-2Dac');
    config()->set('services.webpush.private_key', 'PqxO_0LoJ-mivcJylL8qMx076nQ2cVJPveFlAIiO0tk');
    config()->set('services.webpush.subject', 'https://aeron-admin-7wf.pages.dev');
});

it('registers, deduplicates, lists, and unsubscribes admin PWA push devices', function (): void {
    $owner = User::role('owner')->firstOrFail();
    Sanctum::actingAs($owner);

    $statusBefore = $this->getJson('/api/v1/admin/push/status')
        ->assertOk()
        ->assertJsonPath('configured', true)
        ->assertJsonPath('my_device_count', 0);

    expect($statusBefore->json('vapid_public_key'))->not->toBeEmpty();

    $endpoint = 'https://web.push.apple.com/QHSampleEndpointToken123456';

    // Subscribe device
    $this->postJson('/api/v1/admin/push/subscribe', [
        'endpoint' => $endpoint,
        'keys' => [
            'p256dh' => 'BIPUL12DLfytvTajnryr2PRdAgXS3HGKiLqndGcJGabyhHheJYlNGCeXl1dn18gSJ1WAkAPIxr4gK0_dQds4yiI',
            'auth' => 'FPssNDTKnInHVndSTdbKFw',
        ],
        'content_encoding' => 'aes128gcm',
        'device_label' => 'iPhone Safari PWA',
    ])->assertCreated();

    // Re-subscribing same endpoint updates rather than duplicating
    $this->postJson('/api/v1/admin/push/subscribe', [
        'endpoint' => $endpoint,
        'keys' => [
            'p256dh' => 'BIPUL12DLfytvTajnryr2PRdAgXS3HGKiLqndGcJGabyhHheJYlNGCeXl1dn18gSJ1WAkAPIxr4gK0_dQds4yiI',
            'auth' => 'FPssNDTKnInHVndSTdbKFw',
        ],
        'content_encoding' => 'aes128gcm',
        'device_label' => 'iPhone 16 Pro PWA',
    ])->assertCreated();

    $this->getJson('/api/v1/admin/push/status')
        ->assertOk()
        ->assertJsonPath('my_device_count', 1)
        ->assertJsonPath('devices.0.device_label', 'iPhone 16 Pro PWA');

    // Unsubscribe
    $this->postJson('/api/v1/admin/push/unsubscribe', [
        'endpoint' => $endpoint,
    ])->assertOk()->assertJsonPath('deleted', 1);

    $this->getJson('/api/v1/admin/push/status')
        ->assertOk()
        ->assertJsonPath('my_device_count', 0);
});

it('sends web push on new online order and only sends owner SMS when explicitly enabled in settings', function (): void {
    $owner = User::role('owner')->firstOrFail();
    Sanctum::actingAs($owner);

    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'Pods'])->assertCreated()->json('data');
    $prod = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Black Elite',
        'brand' => 'Aeron',
        'variants' => [[
            'sku' => 'PUSH-TEST-001',
            'flavor' => 'Banana',
            'cost' => 150,
            'price' => 350,
            'initial_stock' => 10,
        ]],
    ])->assertCreated()->json('data');
    $variantId = $prod['variants'][0]['id'];

    $capturedPayloads = [];
    $mockPush = Mockery::mock(WebPushService::class)->makePartial();
    $mockPush->shouldReceive('sendToAllAdmins')
        ->twice()
        ->andReturnUsing(function (array $payload) use (&$capturedPayloads) {
            $capturedPayloads[] = $payload;

            return ['sent' => 1, 'failed' => 0, 'pruned' => 0, 'total' => 1, 'errors' => []];
        });
    app()->instance(WebPushService::class, $mockPush);

    // 1. Default settings: owner_new_order_sms_enabled is OFF -> Web Push fires, NO owner SMS queued
    $order1 = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Juan Dela Cruz',
        'customer_phone' => '09171234567',
        'fulfillment_type' => 'delivery',
        'delivery_address' => 'Session Road, Baguio',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variantId, 'quantity' => 1]],
    ])->assertCreated()->json('data');

    $this->assertDatabaseMissing('sms_logs', [
        'trigger_type' => 'new_order_owner',
        'reference_id' => $order1['id'],
    ]);
    expect($capturedPayloads)->toHaveCount(1);
    expect($capturedPayloads[0]['title'])->toContain('New Order');
    expect($capturedPayloads[0]['body'])->toContain('Juan Dela Cruz');
    expect($capturedPayloads[0]['url'])->toBe('/orders');

    // 2. Enable owner_new_order_sms_enabled in Settings -> owner SMS queues again as optional fallback
    $this->putJson('/api/v1/admin/settings', [
        'settings' => [
            'owner_new_order_sms_enabled' => true,
        ],
    ])->assertOk()->assertJsonPath('settings.owner_new_order_sms_enabled', true);

    $order2 = $this->postJson('/api/v1/storefront/checkout', [
        'customer_name' => 'Maria Clara',
        'customer_phone' => '09179876543',
        'fulfillment_type' => 'meetup',
        'delivery_address' => 'Burnham Park 3PM',
        'payment_method' => 'cod',
        'items' => [['variant_id' => $variantId, 'quantity' => 1]],
    ])->assertCreated()->json('data');

    $this->assertDatabaseHas('sms_logs', [
        'trigger_type' => 'new_order_owner',
        'reference_id' => $order2['id'],
    ]);
    expect($capturedPayloads)->toHaveCount(2);
});

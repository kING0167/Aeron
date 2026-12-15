<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);
});

it('creates categories, products with flavor variants, receives supplier purchases, adjusts stock, and runs stocktake', function (): void {
    // Create category
    $cat = $this->postJson('/api/v1/admin/categories', [
        'name' => 'Pod Juices',
        'description' => 'Salt nic & freebase flavors',
    ])->assertCreated()->json('data');

    // Create product with 2 flavors
    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'CloudX Salt Nic 30ml',
        'brand' => 'CloudX',
        'variants' => [
            ['flavor' => 'Menthol Breeze', 'price' => 350, 'cost_price' => 180, 'low_stock_threshold' => 10],
            ['flavor' => 'Classic Tobacco', 'price' => 350, 'cost_price' => 180, 'low_stock_threshold' => 5],
        ],
    ])->assertCreated()->json('data');

    $variant1 = $product['variants'][0];
    $variant2 = $product['variants'][1];

    // Both start at 0 on_hand -> both show in low stock
    $this->getJson('/api/v1/admin/inventory/low-stock')
        ->assertOk()
        ->assertJsonCount(2, 'data');

    // Create supplier & receive purchase
    $supplier = $this->postJson('/api/v1/admin/suppliers', [
        'name' => 'Manila Vape Distro',
        'phone' => '09171234567',
    ])->assertCreated()->json('data');

    $this->postJson('/api/v1/admin/purchases', [
        'supplier_id' => $supplier['id'],
        'notes' => 'Initial stock',
        'items' => [
            ['variant_id' => $variant1['id'], 'quantity' => 50, 'unit_cost' => 175],
            ['variant_id' => $variant2['id'], 'quantity' => 4, 'unit_cost' => 190],
        ],
    ])->assertCreated()
        ->assertJsonPath('data.total_cost', '9510.00');

    // Verify variant1 is no longer low stock, variant2 (4 <= 5) is still low stock
    $this->getJson('/api/v1/admin/inventory/low-stock')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.variant_id', $variant2['id']);

    // Manual negative adjustment (-2 damaged)
    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $variant1['id'],
        'quantity' => -2,
        'reason' => 'Leaked bottles',
    ])->assertCreated()
        ->assertJsonPath('data.balance_after', 48);

    // Prevent negative stock
    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $variant2['id'],
        'quantity' => -10,
        'reason' => 'Too much removed',
    ])->assertUnprocessable();

    // Stocktake: physical count for variant1 is 46 (system 48 -> -2 discrepancy)
    $this->postJson('/api/v1/admin/stocktakes', [
        'notes' => 'Weekly count',
        'items' => [
            ['variant_id' => $variant1['id'], 'counted_quantity' => 46],
            ['variant_id' => $variant2['id'], 'counted_quantity' => 4],
        ],
    ])->assertCreated()
        ->assertJsonPath('data.items.0.discrepancy', -2)
        ->assertJsonPath('data.items.1.discrepancy', 0);

    // Movements ledger has full traceable history (purchase + adjustment + stocktake for variant1 = 3)
    $this->getJson('/api/v1/admin/inventory/movements?variant_id='.$variant1['id'])
        ->assertOk()
        ->assertJsonCount(3, 'data');

    // Settings update works
    $this->putJson('/api/v1/admin/settings', [
        'settings' => [
            'delivery_fee' => 75,
            'min_order_amount' => 400,
        ],
    ])->assertOk()
        ->assertJsonPath('settings.delivery_fee', 75)
        ->assertJsonPath('settings.min_order_amount', 400);

    // Creating a product with initial_stock immediately records opening stock movement and makes it available
    $seededProduct = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Ready To Sell Pod',
        'variants' => [
            ['flavor' => 'Grape Ice', 'price' => 325, 'cost_price' => 155, 'initial_stock' => 12, 'low_stock_threshold' => 2],
        ],
    ])->assertCreated()->json('data');

    expect($seededProduct['variants'][0]['inventory']['on_hand'])->toBe(12);
});

it('uploads to Supabase Storage and cleans up files when product photos or QR codes are replaced or deleted', function (): void {
    config([
        'services.supabase.url' => 'https://demo.supabase.co',
        'services.supabase.service_key' => 'test-service-key',
        'services.supabase.storage_bucket' => 'aeron-uploads',
    ]);

    Http::fake([
        'https://demo.supabase.co/storage/v1/object/*' => Http::response(['Key' => 'aeron-uploads/ok'], 200),
        'https://demo.supabase.co/storage/v1/object/aeron-uploads' => Http::response([['name' => 'ok']], 200),
    ]);

    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'Pods'])->assertCreated()->json('data');

    // 1. Create product with photo -> uploads to Supabase Storage
    $created = $this->post('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Aeron X Pod',
        'image' => UploadedFile::fake()->image('pod1.png', 100, 100),
        'variants' => [
            ['flavor' => 'Mint', 'price' => 250, 'cost_price' => 100],
        ],
    ])->assertCreated()->json('data');

    $firstUrl = $created['image_url'];
    expect($firstUrl)->toStartWith('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/products/');
    $firstObjectPath = str_replace('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/', '', $firstUrl);

    // 2. Replace product photo -> uploads new image and deletes old image from Supabase
    $updated = $this->post('/api/v1/admin/products/'.$created['id'], [
        '_method' => 'PUT',
        'image' => UploadedFile::fake()->image('pod2.png', 100, 100),
    ])->assertOk()->json('data');

    $secondUrl = $updated['image_url'];
    expect($secondUrl)->not->toBe($firstUrl);
    $secondObjectPath = str_replace('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/', '', $secondUrl);

    Http::assertSent(fn ($req) => $req->method() === 'DELETE'
        && $req->url() === 'https://demo.supabase.co/storage/v1/object/aeron-uploads'
        && ($req->data()['prefixes'] ?? []) === [$firstObjectPath]
    );

    // 3. Delete product -> deletes current image from Supabase
    $this->deleteJson('/api/v1/admin/products/'.$created['id'])->assertOk();

    Http::assertSent(fn ($req) => $req->method() === 'DELETE'
        && $req->url() === 'https://demo.supabase.co/storage/v1/object/aeron-uploads'
        && ($req->data()['prefixes'] ?? []) === [$secondObjectPath]
    );

    // 4. Replacing GCash QR deletes previous QR from Supabase
    $qr1 = $this->post('/api/v1/admin/settings/payment-qr', [
        'method' => 'gcash',
        'qr_image' => UploadedFile::fake()->image('qr1.png', 100, 100),
    ])->assertOk()->json('url');
    $qr1ObjectPath = str_replace('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/', '', $qr1);

    $this->post('/api/v1/admin/settings/payment-qr', [
        'method' => 'gcash',
        'qr_image' => UploadedFile::fake()->image('qr2.png', 100, 100),
    ])->assertOk();

    Http::assertSent(fn ($req) => $req->method() === 'DELETE'
        && $req->url() === 'https://demo.supabase.co/storage/v1/object/aeron-uploads'
        && ($req->data()['prefixes'] ?? []) === [$qr1ObjectPath]
    );

    // 5. Uploading & replacing Stall Drop-off photo saves to pickup_stall_image and cleans up previous photo
    $stall1 = $this->post('/api/v1/admin/settings/stall-image', [
        'stall_image' => UploadedFile::fake()->image('stall1.png', 100, 100),
    ])->assertOk()->json('url');
    expect($stall1)->toStartWith('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/stall/');
    $stall1ObjectPath = str_replace('https://demo.supabase.co/storage/v1/object/public/aeron-uploads/', '', $stall1);

    $this->post('/api/v1/admin/settings/stall-image', [
        'stall_image' => UploadedFile::fake()->image('stall2.png', 100, 100),
    ])->assertOk();

    Http::assertSent(fn ($req) => $req->method() === 'DELETE'
        && $req->url() === 'https://demo.supabase.co/storage/v1/object/aeron-uploads'
        && ($req->data()['prefixes'] ?? []) === [$stall1ObjectPath]
    );
});

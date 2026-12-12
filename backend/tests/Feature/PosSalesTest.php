<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);
});

it('handles POS shift open, discounted split-payment sales, stock deduction, and EOD cash closing variance', function (): void {
    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'Disposables'])->assertCreated()->json('data');
    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'PuffBar 5000',
        'variants' => [
            ['flavor' => 'Cool Mint', 'price' => 500, 'cost_price' => 250],
        ],
    ])->assertCreated()->json('data');
    $variantId = $product['variants'][0]['id'];

    // Stock in 20 units
    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $variantId,
        'quantity' => 20,
        'reason' => 'Opening stock',
    ])->assertCreated();

    // Selling without an open shift fails
    $this->postJson('/api/v1/admin/pos/sales', [
        'items' => [['variant_id' => $variantId, 'quantity' => 1]],
        'payments' => [['method' => 'cash', 'amount' => 500]],
    ])->assertUnprocessable();

    // Open shift with PHP 1,000 opening cash
    $shift = $this->postJson('/api/v1/admin/pos/shifts/open', [
        'opening_cash' => 1000,
    ])->assertCreated()->json('data');

    // Sale 1: 2 units = 1000, 10% discount (-100) => total 900. Split payment: 500 cash + 400 GCash
    $sale = $this->postJson('/api/v1/admin/pos/sales', [
        'items' => [['variant_id' => $variantId, 'quantity' => 2]],
        'discount_type' => 'percent',
        'discount_value' => 10,
        'customer_name' => 'Juan',
        'customer_phone' => '09175551234',
        'payments' => [
            ['method' => 'cash', 'amount' => 500],
            ['method' => 'gcash', 'amount' => 400, 'reference_number' => 'GC-998877'],
        ],
    ])->assertCreated()->json('data');

    expect((float) $sale['subtotal'])->toBe(1000.0);
    expect((float) $sale['discount'])->toBe(100.0);
    expect((float) $sale['total'])->toBe(900.0);
    expect($sale['payments'])->toHaveCount(2);

    // Stock reduced from 20 to 18
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 18);

    // Deleting an open shift is blocked
    $this->deleteJson("/api/v1/admin/pos/shifts/{$shift['id']}")->assertUnprocessable();

    // Close shift: expected cash = 1000 opening + 500 cash sale = 1500. Counted = 1480 => variance = -20
    $this->postJson("/api/v1/admin/pos/shifts/{$shift['id']}/close", [
        'counted_cash' => 1480,
    ])->assertOk()
        ->assertJsonPath('data.expected_cash', '1500.00')
        ->assertJsonPath('data.variance', '-20.00');

    // Deleting the closed shift succeeds and preserves the linked POS sale
    $this->deleteJson("/api/v1/admin/pos/shifts/{$shift['id']}")->assertOk();
    $this->assertDatabaseMissing('pos_shifts', ['id' => $shift['id']]);
    $this->assertDatabaseHas('orders', ['id' => $sale['id'], 'pos_shift_id' => null]);
});

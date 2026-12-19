<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);
});

it('lists archived variants with saved stock, restores them to active inventory, and force-deletes unused variants', function (): void {
    $cat = $this->postJson('/api/v1/admin/categories', [
        'name' => 'Pods Archive Test',
    ])->assertCreated()->json('data');

    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Test Pod 50K',
        'brand' => 'AERON',
        'variants' => [
            ['flavor' => 'Matcha Ice', 'price' => 300, 'cost_price' => 150],
            ['flavor' => 'Melon Ice', 'price' => 300, 'cost_price' => 150],
        ],
    ])->assertCreated()->json('data');

    $v1 = $product['variants'][0];
    $v2 = $product['variants'][1];

    // Add 7 units to v1 before archiving
    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $v1['id'],
        'quantity' => 7,
        'reason' => 'Initial shelf stock',
    ])->assertCreated();

    // Archive v1
    $this->deleteJson("/api/v1/admin/variants/{$v1['id']}")
        ->assertOk();

    // Active inventory no longer has v1
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.variant_id', $v2['id']);

    // Archived inventory shows v1 with its 7 units intact
    $this->getJson('/api/v1/admin/inventory/archived')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.variant_id', $v1['id'])
        ->assertJsonPath('data.0.on_hand', 7)
        ->assertJsonPath('data.0.variant.flavor', 'Matcha Ice');

    // Restore v1 -> returns to active inventory with 7 units intact and disappears from archived
    $this->postJson("/api/v1/admin/variants/{$v1['id']}/restore")
        ->assertOk()
        ->assertJsonPath('data.is_active', true);

    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonCount(2, 'data');

    $this->getJson('/api/v1/admin/inventory/archived')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    // Archive v2 (unused) and permanently delete it
    $this->deleteJson("/api/v1/admin/variants/{$v2['id']}")->assertOk();
    $this->deleteJson("/api/v1/admin/variants/{$v2['id']}/force")->assertOk();

    $this->getJson('/api/v1/admin/inventory/archived')
        ->assertOk()
        ->assertJsonCount(0, 'data');
});

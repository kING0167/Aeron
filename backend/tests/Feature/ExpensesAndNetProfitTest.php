<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);
});

it('manages operating expenses and deducts them in Reports and Dashboard Net Profit', function (): void {
    // 1. Create a POS sale with known gross profit: 2 x 500 = 1000 sales, 2 x 250 = 500 COGS => 500 gross profit
    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'Pods'])->assertCreated()->json('data');
    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Flava Test',
        'variants' => [
            ['flavor' => 'Mango Ice', 'price' => 500, 'cost_price' => 250, 'initial_stock' => 10],
        ],
    ])->assertCreated()->json('data');
    $variantId = $product['variants'][0]['id'];

    $this->postJson('/api/v1/admin/pos/shifts/open', ['opening_cash' => 1000])->assertCreated();
    $this->postJson('/api/v1/admin/pos/sales', [
        'items' => [['variant_id' => $variantId, 'quantity' => 2]],
        'payments' => [['method' => 'cash', 'amount' => 1000]],
    ])->assertCreated();

    // 2. Log delivery gas (120) and supplier shipping (80) => total expenses = 200
    $today = now()->toDateString();
    $exp1 = $this->postJson('/api/v1/admin/expenses', [
        'category' => 'delivery',
        'description' => 'Rider gas for Baguio delivery',
        'amount' => 120,
        'payment_method' => 'cash',
        'expense_date' => $today,
    ])->assertCreated()->json('data');

    $exp2 = $this->postJson('/api/v1/admin/expenses', [
        'category' => 'supplier_shipping',
        'description' => 'J&T cargo fee from Manila',
        'amount' => 80,
        'payment_method' => 'gcash',
        'expense_date' => $today,
        'reference_number' => 'JT-9001',
    ])->assertCreated()->json('data');

    // Filter expenses by category
    $this->getJson('/api/v1/admin/expenses?category=delivery')
        ->assertOk()
        ->assertJsonPath('summary.total_amount', 120)
        ->assertJsonCount(1, 'data');

    // Reports calculate Net Profit = Gross Profit (500) - Expenses (200) = 300
    $report = $this->getJson('/api/v1/admin/reports/sales-profit?period=daily')
        ->assertOk()
        ->json('data.totals');

    expect((float) $report['gross_profit'])->toBe(500.0);
    expect((float) $report['total_expenses'])->toBe(200.0);
    expect((float) $report['net_profit'])->toBe(300.0);
    expect((float) $report['net_margin_percent'])->toBe(30.0);

    // Dashboard shows today's expenses & net profit
    $dash = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data');
    expect((float) $dash['today_gross_profit'])->toBe(500.0);
    expect((float) $dash['today_expenses'])->toBe(200.0);
    expect((float) $dash['today_net_profit'])->toBe(300.0);

    // Update & delete expense
    $this->putJson("/api/v1/admin/expenses/{$exp1['id']}", ['amount' => 150])
        ->assertOk()
        ->assertJsonPath('data.amount', '150.00');

    $this->deleteJson("/api/v1/admin/expenses/{$exp2['id']}")->assertOk();
    $this->assertDatabaseMissing('expenses', ['id' => $exp2['id']]);
});

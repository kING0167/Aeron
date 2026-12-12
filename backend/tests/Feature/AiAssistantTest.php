<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $owner = User::query()->where('email', 'bulongkingsly@gmail.com')->firstOrFail();
    Sanctum::actingAs($owner);
});

it('executes read-only tools immediately and requires owner approval before mutating stock or prices via AI', function (): void {
    $cat = $this->postJson('/api/v1/admin/categories', ['name' => 'E-Liquids'])->assertCreated()->json('data');
    $product = $this->postJson('/api/v1/admin/products', [
        'category_id' => $cat['id'],
        'name' => 'Frost Mint 30ml',
        'variants' => [
            ['flavor' => 'Ice Mint', 'price' => 300, 'cost_price' => 150],
        ],
    ])->assertCreated()->json('data');
    $variantId = $product['variants'][0]['id'];

    $this->postJson('/api/v1/admin/inventory/adjust', [
        'variant_id' => $variantId,
        'quantity' => 10,
        'reason' => 'Initial stock',
    ])->assertCreated();

    // Mock Ollama responding with a read tool call, then a proposal tool call, then a final text reply
    Http::fake([
        '*/api/chat' => Http::sequence()
            ->push([
                'message' => [
                    'role' => 'assistant',
                    'content' => '',
                    'tool_calls' => [
                        ['function' => ['name' => 'get_stock_levels', 'arguments' => ['search' => 'Ice Mint']]],
                    ],
                ],
            ])
            ->push([
                'message' => [
                    'role' => 'assistant',
                    'content' => '',
                    'tool_calls' => [
                        [
                            'function' => [
                                'name' => 'propose_stock_adjustment',
                                'arguments' => [
                                    'variant_id' => $variantId,
                                    'quantity' => 5,
                                    'reason' => 'Found 5 extra units in backroom',
                                ],
                            ],
                        ],
                    ],
                ],
            ])
            ->push([
                'message' => [
                    'role' => 'assistant',
                    'content' => 'You currently have 10 units of Frost Mint (Ice Mint). I prepared a +5 stock adjustment proposal for your approval.',
                ],
            ]),
    ]);

    $conv = $this->postJson('/api/v1/admin/ai/conversations', ['title' => 'Stock check'])
        ->assertCreated()
        ->json('data');

    $reply = $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'How many Ice Mint do we have, and prepare a +5 adjustment?',
    ])->assertOk()->json();

    expect($reply['created_actions'])->toHaveCount(1);
    $actionId = $reply['created_actions'][0]['id'];
    expect($reply['created_actions'][0]['status'])->toBe('pending');

    // Stock MUST STILL BE 10 before owner approves!
    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 10);

    // Owner approves the pending AI action -> stock becomes 15 and audit log is written
    $this->postJson("/api/v1/admin/ai/actions/{$actionId}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'executed')
        ->assertJsonPath('data.result.balance_after', 15);

    $this->getJson('/api/v1/admin/inventory')
        ->assertOk()
        ->assertJsonPath('data.0.on_hand', 15);

    $this->assertDatabaseHas('audit_logs', ['action' => 'ai.action.executed']);
});

it('sends multi-turn conversation history in chronological order with the latest user question last', function (): void {
    $capturedPayloads = [];
    Http::fake([
        '*/api/tags' => Http::response(['models' => [['name' => 'llama3.1:8b']]], 200),
        '*/api/chat' => function ($request) use (&$capturedPayloads) {
            $capturedPayloads[] = $request->data();

            return Http::response([
                'message' => [
                    'role' => 'assistant',
                    'content' => 'Handled: '.end($request->data()['messages'])['content'],
                ],
            ], 200);
        },
    ]);

    $conv = $this->postJson('/api/v1/admin/ai/conversations', ['title' => 'Multi-turn'])
        ->assertCreated()
        ->json('data');

    $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'hello',
    ])->assertOk();

    $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'what product has a flavor mango',
    ])->assertOk();

    $secondTurnMessages = $capturedPayloads[1]['messages'];
    $nonSystem = array_values(array_filter($secondTurnMessages, fn ($m) => $m['role'] !== 'system'));

    expect($nonSystem[0]['role'])->toBe('user');
    expect($nonSystem[0]['content'])->toBe('hello');
    expect(end($nonSystem)['role'])->toBe('user');
    expect(end($nonSystem)['content'])->toBe('what product has a flavor mango');
});

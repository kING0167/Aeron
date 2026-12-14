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

it('recognizes short follow-up confirmations like "okay send it" and queues a pending SMS broadcast approval', function (): void {
    $capturedTools = [];
    $callIndex = 0;

    Http::fake([
        '*/api/tags' => Http::response(['models' => [['name' => 'llama3.1:8b']]], 200),
        '*/api/chat' => function ($request) use (&$capturedTools, &$callIndex) {
            $callIndex++;
            $capturedTools[] = $request->data()['tools'] ?? [];

            if ($callIndex === 1) {
                return Http::response([
                    'message' => [
                        'role' => 'assistant',
                        'content' => 'Here is a factual new-stock SMS draft: "AERON: New stocks have arrived. Check our catalog." Would you like me to prepare this for Pending Approvals?',
                    ],
                ], 200);
            }

            if ($callIndex === 2) {
                return Http::response([
                    'message' => [
                        'role' => 'assistant',
                        'content' => '',
                        'tool_calls' => [
                            [
                                'function' => [
                                    'name' => 'propose_sms_broadcast',
                                    'arguments' => [
                                        'message' => 'AERON: New stocks have arrived. Check our catalog for availability.',
                                    ],
                                ],
                            ],
                        ],
                    ],
                ], 200);
            }

            return Http::response([
                'message' => [
                    'role' => 'assistant',
                    'content' => 'I queued the SMS broadcast in Pending Approvals. Click Approve when you are ready to send.',
                ],
            ], 200);
        },
    ]);

    $conv = $this->postJson('/api/v1/admin/ai/conversations', ['title' => 'SMS Broadcast'])
        ->assertCreated()
        ->json('data');

    // Turn 1: general question about messaging opted-in customers
    $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'Can you help me write a new stock notice for opted-in customers?',
    ])->assertOk();

    // Turn 2: short follow-up confirmation "okay send it" -> must enable proposal tools & create Pending Approval
    $reply = $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'okay send it',
    ])->assertOk()->json();

    expect($capturedTools[1])->not->toBeEmpty();
    expect($reply['created_actions'])->toHaveCount(1);
    expect($reply['created_actions'][0]['tool_name'])->toBe('propose_sms_broadcast');
    expect($reply['created_actions'][0]['status'])->toBe('pending');
});

it('exposes configurable storefront_url to AI chat and supports direct SMS to a specific customer', function (): void {
    $this->putJson('/api/v1/admin/settings', [
        'settings' => ['storefront_url' => 'https://aeronbaguio.com'],
    ])->assertOk()->assertJsonPath('settings.storefront_url', 'https://aeronbaguio.com');

    $capturedSnapshot = '';
    Http::fake([
        '*/api/tags' => Http::response(['models' => [['name' => 'llama3.1:8b']]], 200),
        '*/api/chat' => function ($request) use (&$capturedSnapshot) {
            foreach ($request->data()['messages'] as $m) {
                if (($m['role'] ?? '') === 'system' && str_contains((string) ($m['content'] ?? ''), 'STORE PROFILE:')) {
                    $capturedSnapshot = (string) $m['content'];
                }
            }

            return Http::response([
                'message' => ['role' => 'assistant', 'content' => 'Your storefront URL is https://aeronbaguio.com.'],
            ], 200);
        },
    ]);

    $conv = $this->postJson('/api/v1/admin/ai/conversations', ['title' => 'Website URL'])->assertCreated()->json('data');
    $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'What is our storefront website link?',
    ])->assertOk();

    expect($capturedSnapshot)->toContain('Storefront Website URL: https://aeronbaguio.com');

    // Direct SMS to a specific phone number
    $this->postJson('/api/v1/admin/sms/send-direct', [
        'phone' => '09171234567',
        'message' => 'Hi! Your order is ready at Dropline Stall #10. Visit https://aeronbaguio.com',
    ])->assertCreated()
        ->assertJsonPath('data.recipient_phone', '09171234567')
        ->assertJsonPath('data.trigger_type', 'direct_message');
});

it('routes AI chat and tool proposals through GeminiClient when AI_PROVIDER is gemini', function (): void {
    config()->set('services.ai.provider', 'gemini');
    config()->set('services.gemini.api_key', 'test-gemini-key');
    config()->set('services.gemini.model', 'gemini-3.5-flash-lite');

    Http::fake([
        'https://generativelanguage.googleapis.com/v1beta/models' => Http::response([
            'models' => [['name' => 'models/gemini-3.5-flash-lite'], ['name' => 'models/gemini-3.5-flash']],
        ], 200),
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent' => Http::sequence()
            ->push([
                'candidates' => [[
                    'content' => [
                        'role' => 'model',
                        'parts' => [[
                            'functionCall' => [
                                'name' => 'propose_direct_sms',
                                'args' => [
                                    'phone' => '09175551111',
                                    'customer_name' => 'Alex',
                                    'message' => 'AERON: Your order is ready for pickup.',
                                ],
                            ],
                        ]],
                    ],
                ]],
            ])
            ->push([
                'candidates' => [[
                    'content' => [
                        'role' => 'model',
                        'parts' => [[
                            'text' => 'I queued a direct SMS proposal for Alex in Pending Approvals.',
                        ]],
                    ],
                ]],
            ]),
    ]);

    $this->getJson('/api/v1/admin/ai/status')
        ->assertOk()
        ->assertJsonPath('provider', 'gemini')
        ->assertJsonPath('ollama.online', true);

    $conv = $this->postJson('/api/v1/admin/ai/conversations', ['title' => 'Gemini Test'])->assertCreated()->json('data');
    $reply = $this->postJson("/api/v1/admin/ai/conversations/{$conv['id']}/messages", [
        'message' => 'Send a direct SMS to Alex at 09175551111 that his order is ready.',
    ])->assertOk()->json();

    expect($reply['created_actions'])->toHaveCount(1);
    expect($reply['created_actions'][0]['tool_name'])->toBe('propose_direct_sms');
    expect($reply['created_actions'][0]['status'])->toBe('pending');
});

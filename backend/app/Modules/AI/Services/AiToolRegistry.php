<?php

namespace App\Modules\AI\Services;

use App\Modules\AI\Models\AiAction;
use App\Modules\AI\Models\AiConversation;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Expenses\Models\Expense;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Orders\Models\Order;
use App\Modules\Purchasing\Models\Supplier;
use App\Modules\Reports\Services\ReportsService;
use App\Modules\Settings\Models\Location;

class AiToolRegistry
{
    public function __construct(
        private readonly ReportsService $reportsService,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function toolDefinitions(): array
    {
        return [
            $this->tool('get_stock_levels', 'Get live stock quantities (on_hand, reserved, available, price, cost) for products/flavors. Optional search filter.', [
                'search' => ['type' => 'string', 'description' => 'Optional product name, flavor, brand, or SKU to filter by.'],
            ]),
            $this->tool('get_low_stock_items', 'List all active variants at or below their low-stock threshold.', []),
            $this->tool('get_sales_and_profit_report', 'Get accurate sales, COGS, gross profit, operating expenses, net profit, margins, and channel breakdown calculated by Laravel.', [
                'period' => ['type' => 'string', 'enum' => ['daily', 'weekly', 'monthly'], 'description' => 'Aggregation bucket.'],
                'from' => ['type' => 'string', 'description' => 'Optional start date YYYY-MM-DD.'],
                'to' => ['type' => 'string', 'description' => 'Optional end date YYYY-MM-DD.'],
            ]),
            $this->tool('get_expenses_summary', 'Get operating expenses (delivery, supplier shipping, packaging, rent, utilities, marketing, salary, other) with category breakdown and recent entries.', [
                'category' => ['type' => 'string', 'description' => 'Optional category filter (delivery, supplier_shipping, packaging, rent, utilities, marketing, salary, other).'],
                'from' => ['type' => 'string', 'description' => 'Optional start date YYYY-MM-DD.'],
                'to' => ['type' => 'string', 'description' => 'Optional end date YYYY-MM-DD.'],
            ]),
            $this->tool('get_best_sellers', 'Get top-selling products and flavors by units sold and gross profit.', [
                'days' => ['type' => 'integer', 'description' => 'Lookback window in days (default 30).'],
                'limit' => ['type' => 'integer', 'description' => 'Number of items (default 10).'],
            ]),
            $this->tool('list_recent_orders', 'List recent online or POS orders with status and totals.', [
                'status' => ['type' => 'string', 'description' => 'Optional status filter (placed, confirmed, out_for_delivery, delivered, completed, cancelled).'],
                'channel' => ['type' => 'string', 'enum' => ['online', 'pos'], 'description' => 'Optional channel filter.'],
                'limit' => ['type' => 'integer', 'description' => 'Max rows (default 10).'],
            ]),
            $this->tool('get_order_details', 'Get full details of a specific order by its order_number.', [
                'order_number' => ['type' => 'string', 'description' => 'Exact order number, e.g., ORD-... or POS-...'],
            ], ['order_number']),
            $this->tool('list_suppliers', 'List active suppliers with their IDs, names, and contact info.', []),

            // Approval-gated proposal tools (never mutate immediately!)
            $this->tool('propose_stock_adjustment', 'Prepare a stock adjustment proposal for owner approval. Does NOT change stock until approved.', [
                'variant_id' => ['type' => 'integer', 'description' => 'ID of the product variant.'],
                'quantity' => ['type' => 'integer', 'description' => 'Signed delta (+ to add, - to subtract).'],
                'reason' => ['type' => 'string', 'description' => 'Reason for the stock adjustment.'],
            ], ['variant_id', 'quantity', 'reason']),
            $this->tool('propose_purchase', 'Prepare a supplier stock-in purchase proposal for owner approval.', [
                'supplier_id' => ['type' => 'integer', 'description' => 'ID of the supplier.'],
                'notes' => ['type' => 'string', 'description' => 'Optional purchase notes.'],
                'items' => [
                    'type' => 'array',
                    'description' => 'List of {variant_id, quantity, unit_cost} items.',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'variant_id' => ['type' => 'integer'],
                            'quantity' => ['type' => 'integer'],
                            'unit_cost' => ['type' => 'number'],
                        ],
                        'required' => ['variant_id', 'quantity', 'unit_cost'],
                    ],
                ],
            ], ['supplier_id', 'items']),
            $this->tool('propose_price_change', 'Prepare a selling price change proposal for a product variant for owner approval.', [
                'variant_id' => ['type' => 'integer', 'description' => 'ID of the product variant.'],
                'new_price' => ['type' => 'number', 'description' => 'Proposed new selling price in PHP.'],
                'reason' => ['type' => 'string', 'description' => 'Reason for changing price.'],
            ], ['variant_id', 'new_price']),
            $this->tool('propose_order_status_update', 'Prepare an order status update proposal for owner approval.', [
                'order_number' => ['type' => 'string', 'description' => 'Order number to update.'],
                'new_status' => ['type' => 'string', 'enum' => ['confirmed', 'out_for_delivery', 'ready_for_pickup', 'delivered', 'failed_delivery', 'cancelled']],
                'note' => ['type' => 'string', 'description' => 'Optional status note or cancellation reason.'],
                'id_verified' => ['type' => 'boolean', 'description' => 'Required true when new_status is delivered.'],
            ], ['order_number', 'new_status']),
            $this->tool('propose_expense', 'Prepare an operating expense entry (delivery gas, supplier shipping, packaging, rent, utilities, marketing, salary, other) for owner approval.', [
                'category' => ['type' => 'string', 'enum' => Expense::CATEGORIES, 'description' => 'Expense category.'],
                'description' => ['type' => 'string', 'description' => 'Short description of the expense (e.g., Grab delivery gas).'],
                'amount' => ['type' => 'number', 'description' => 'Amount in PHP (must be > 0).'],
                'payment_method' => ['type' => 'string', 'enum' => ['cash', 'gcash', 'bank_transfer'], 'description' => 'How the expense was paid (default cash).'],
                'expense_date' => ['type' => 'string', 'description' => 'Optional YYYY-MM-DD date (defaults to today).'],
                'notes' => ['type' => 'string', 'description' => 'Optional additional notes.'],
            ], ['category', 'description', 'amount']),
            $this->tool('propose_sms_broadcast', 'Draft a new-stock SMS broadcast to all active store customers for owner approval. Keep wording factual (RA 11900).', [
                'message' => ['type' => 'string', 'description' => 'Factual SMS message (max 320 chars) for active store customers.'],
            ], ['message']),
            $this->tool('propose_direct_sms', 'Draft a direct SMS message to one specific customer or phone number for owner approval.', [
                'phone' => ['type' => 'string', 'description' => 'Recipient Philippine mobile number (e.g. 09171234567).'],
                'customer_name' => ['type' => 'string', 'description' => 'Optional recipient customer name for summary clarity.'],
                'message' => ['type' => 'string', 'description' => 'Factual SMS message (max 320 chars).'],
            ], ['phone', 'message']),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function proposalToolDefinitions(): array
    {
        return array_values(array_filter(
            $this->toolDefinitions(),
            fn (array $tool) => str_starts_with((string) ($tool['function']['name'] ?? ''), 'propose_'),
        ));
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    public function execute(string $name, array $arguments, AiConversation $conversation): array
    {
        return match ($name) {
            'get_stock_levels' => $this->getStockLevels($arguments),
            'get_low_stock_items' => $this->getLowStockItems(),
            'get_sales_and_profit_report' => $this->reportsService->salesAndProfit(
                period: (string) ($arguments['period'] ?? 'daily'),
                from: isset($arguments['from']) ? (string) $arguments['from'] : null,
                to: isset($arguments['to']) ? (string) $arguments['to'] : null,
            ),
            'get_expenses_summary' => $this->getExpensesSummary($arguments),
            'get_best_sellers' => [
                'best_sellers' => $this->reportsService->bestSellers(
                    days: max(1, min(365, (int) ($arguments['days'] ?? 30))),
                    limit: max(1, min(25, (int) ($arguments['limit'] ?? 10))),
                ),
            ],
            'list_recent_orders' => $this->listRecentOrders($arguments),
            'get_order_details' => $this->getOrderDetails((string) ($arguments['order_number'] ?? '')),
            'list_suppliers' => $this->listSuppliers(),
            'propose_stock_adjustment' => $this->createProposal($conversation, $name, $arguments, $this->summarizeStockAdjustment($arguments)),
            'propose_purchase' => $this->createProposal($conversation, $name, $arguments, $this->summarizePurchase($arguments)),
            'propose_price_change' => $this->createProposal($conversation, $name, $arguments, $this->summarizePriceChange($arguments)),
            'propose_order_status_update' => $this->createProposal($conversation, $name, $arguments, "Update order {$arguments['order_number']} to '{$arguments['new_status']}'"),
            'propose_expense' => $this->createProposal(
                $conversation,
                $name,
                $arguments,
                sprintf(
                    'Log %s expense: %s (PHP %s)',
                    (string) ($arguments['category'] ?? 'other'),
                    (string) ($arguments['description'] ?? 'Expense'),
                    number_format((float) ($arguments['amount'] ?? 0), 2),
                ),
            ),
            'propose_sms_broadcast' => $this->createProposal($conversation, $name, $arguments, 'Broadcast new-stock SMS to active customers'),
            'propose_direct_sms' => $this->createProposal(
                $conversation,
                $name,
                $arguments,
                'Send direct SMS to '.(! empty($arguments['customer_name']) ? "{$arguments['customer_name']} ({$arguments['phone']})" : (string) ($arguments['phone'] ?? 'customer')),
            ),
            default => ['error' => "Unknown tool '{$name}'."],
        };
    }

    /**
     * @param  array<string, mixed>  $properties
     * @param  list<string>  $required
     * @return array<string, mixed>
     */
    private function tool(string $name, string $description, array $properties, array $required = []): array
    {
        return [
            'type' => 'function',
            'function' => [
                'name' => $name,
                'description' => $description,
                'parameters' => [
                    'type' => 'object',
                    'properties' => (object) $properties,
                    'required' => $required,
                ],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    private function getStockLevels(array $args): array
    {
        $locationId = Location::defaultId();
        $rawSearch = isset($args['search']) ? trim((string) $args['search']) : '';
        $ignoredSearch = ['all', 'total', 'everything', 'stock', 'stocks', 'inventory', 'items', 'products', 'null', 'none', '*'];
        $search = in_array(strtolower($rawSearch), $ignoredSearch, true) ? '' : $rawSearch;

        $query = Inventory::query()
            ->with(['variant.product:id,name,brand'])
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($q) => $q->whereNull('deleted_at')->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')));

        if ($search !== '') {
            $term = '%'.strtolower($search).'%';
            $query->whereHas('variant', function ($vq) use ($term): void {
                $vq->whereRaw('LOWER(flavor) LIKE ? OR LOWER(sku) LIKE ?', [$term, $term])
                    ->orWhereHas('product', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ? OR LOWER(COALESCE(brand, \'\')) LIKE ?', [$term, $term]));
            });
        }

        $allRows = $query->get();
        $totalOnHand = (int) $allRows->sum('on_hand');
        $totalReserved = (int) $allRows->sum('reserved');
        $totalAvailable = (int) $allRows->sum(fn (Inventory $inv) => max(0, $inv->on_hand - $inv->reserved));
        $lowStockCount = $allRows->filter(fn (Inventory $inv) => $inv->on_hand <= ($inv->variant?->low_stock_threshold ?? 5))->count();

        $items = $allRows->take(40)->map(fn (Inventory $inv) => [
            'variant_id' => $inv->variant_id,
            'product' => $inv->variant?->product?->name,
            'brand' => $inv->variant?->product?->brand,
            'flavor' => $inv->variant?->flavor,
            'sku' => $inv->variant?->sku,
            'price' => (float) ($inv->variant?->price ?? 0),
            'cost_price' => (float) ($inv->variant?->cost_price ?? 0),
            'on_hand' => $inv->on_hand,
            'reserved' => $inv->reserved,
            'available' => $inv->available,
            'low_stock_threshold' => $inv->variant?->low_stock_threshold,
        ])->values()->all();

        return [
            'filter_applied' => $search !== '' ? $search : null,
            'total_variants' => $allRows->count(),
            'total_on_hand' => $totalOnHand,
            'total_reserved' => $totalReserved,
            'total_available' => $totalAvailable,
            'low_stock_count' => $lowStockCount,
            'items' => $items,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function getLowStockItems(): array
    {
        $locationId = Location::defaultId();

        $items = Inventory::query()
            ->with(['variant.product:id,name,brand'])
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($vq) => $vq
                ->whereNull('deleted_at')
                ->where('is_active', true)
                ->whereColumn('inventory.on_hand', '<=', 'product_variants.low_stock_threshold')
                ->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')->where('is_active', true)))
            ->orderBy('on_hand')
            ->limit(30)
            ->get()
            ->map(fn (Inventory $inv) => [
                'variant_id' => $inv->variant_id,
                'product' => $inv->variant?->product?->name,
                'flavor' => $inv->variant?->flavor,
                'sku' => $inv->variant?->sku,
                'on_hand' => $inv->on_hand,
                'available' => $inv->available,
                'threshold' => $inv->variant?->low_stock_threshold,
            ])->all();

        return ['low_stock_count' => count($items), 'items' => $items];
    }

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    private function listRecentOrders(array $args): array
    {
        $limit = max(1, min(25, (int) ($args['limit'] ?? 10)));
        $validStatuses = ['placed', 'confirmed', 'out_for_delivery', 'delivered', 'completed', 'cancelled', 'failed_delivery'];
        $validChannels = ['online', 'pos'];

        $rawStatus = strtolower(trim((string) ($args['status'] ?? '')));
        $rawChannel = strtolower(trim((string) ($args['channel'] ?? '')));
        $status = in_array($rawStatus, $validStatuses, true) ? $rawStatus : null;
        $channel = in_array($rawChannel, $validChannels, true) ? $rawChannel : null;

        $orders = Order::query()
            ->when($status !== null, fn ($q) => $q->where('status', $status))
            ->when($channel !== null, fn ($q) => $q->where('channel', $channel))
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn (Order $o) => [
                'order_number' => $o->order_number,
                'channel' => $o->channel,
                'status' => $o->status,
                'payment_status' => $o->payment_status,
                'customer_name' => $o->customer_name,
                'total' => (float) $o->total,
                'created_at' => $o->created_at?->toDateTimeString(),
            ])->all();

        return [
            'total_orders_in_store' => Order::query()->count(),
            'returned_count' => count($orders),
            'orders' => $orders,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function listSuppliers(): array
    {
        $suppliers = Supplier::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'contact_person', 'phone'])
            ->all();

        return ['count' => count($suppliers), 'suppliers' => $suppliers];
    }

    /**
     * @param  array<string, mixed>  $args
     * @return array<string, mixed>
     */
    private function getExpensesSummary(array $args): array
    {
        $rawCat = strtolower(trim((string) ($args['category'] ?? '')));
        $category = in_array($rawCat, Expense::CATEGORIES, true) ? $rawCat : null;
        $from = ! empty($args['from']) ? (string) $args['from'] : null;
        $to = ! empty($args['to']) ? (string) $args['to'] : null;

        $query = Expense::query()
            ->when($category !== null, fn ($q) => $q->where('category', $category))
            ->when($from !== null, fn ($q) => $q->whereDate('expense_date', '>=', $from))
            ->when($to !== null, fn ($q) => $q->whereDate('expense_date', '<=', $to));

        $total = round((float) (clone $query)->sum('amount'), 2);
        $byCategory = (clone $query)
            ->selectRaw('category, COUNT(*) as count, COALESCE(SUM(amount), 0) as total')
            ->groupBy('category')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => [
                'category' => $r->category,
                'count' => (int) $r->count,
                'total' => round((float) $r->total, 2),
            ])
            ->all();

        $recent = (clone $query)
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (Expense $e) => [
                'id' => $e->id,
                'date' => $e->expense_date?->toDateString(),
                'category' => $e->category,
                'description' => $e->description,
                'amount' => (float) $e->amount,
                'payment_method' => $e->payment_method,
            ])
            ->all();

        return [
            'category_filter' => $category,
            'from' => $from,
            'to' => $to,
            'total_expenses' => $total,
            'by_category' => $byCategory,
            'recent_expenses' => $recent,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function getOrderDetails(string $orderNumber): array
    {
        $order = Order::query()
            ->with(['items', 'payments'])
            ->where('order_number', strtoupper(trim($orderNumber)))
            ->first();

        if (! $order) {
            return ['error' => "Order '{$orderNumber}' not found."];
        }

        return [
            'order_number' => $order->order_number,
            'channel' => $order->channel,
            'status' => $order->status,
            'payment_status' => $order->payment_status,
            'customer_name' => $order->customer_name,
            'customer_phone' => $order->customer_phone,
            'delivery_address' => $order->delivery_address,
            'subtotal' => (float) $order->subtotal,
            'discount' => (float) $order->discount,
            'delivery_fee' => (float) $order->delivery_fee,
            'total' => (float) $order->total,
            'items' => $order->items->map(fn ($i) => [
                'product' => $i->product_name_snapshot,
                'flavor' => $i->flavor_snapshot,
                'quantity' => $i->quantity,
                'unit_price' => (float) $i->unit_price,
                'line_total' => (float) $i->line_total,
            ])->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function createProposal(AiConversation $conversation, string $toolName, array $payload, string $summary): array
    {
        $action = AiAction::query()->create([
            'conversation_id' => $conversation->id,
            'tool_name' => $toolName,
            'summary' => $summary,
            'payload' => $payload,
            'status' => 'pending',
        ]);

        return [
            'status' => 'pending_approval',
            'action_id' => $action->id,
            'summary' => $summary,
            'message' => 'Proposal saved. The owner must click Approve in the UI before this action is executed.',
        ];
    }

    /**
     * @param  array<string, mixed>  $args
     */
    private function summarizeStockAdjustment(array $args): string
    {
        $variant = ProductVariant::query()->with('product:id,name')->find((int) ($args['variant_id'] ?? 0));
        $label = $variant ? "{$variant->product->name} ({$variant->flavor})" : "Variant #{$args['variant_id']}";
        $qty = (int) ($args['quantity'] ?? 0);
        $sign = $qty > 0 ? "+{$qty}" : (string) $qty;

        return "Adjust stock for {$label} by {$sign} units ({$args['reason']})";
    }

    /**
     * @param  array<string, mixed>  $args
     */
    private function summarizePurchase(array $args): string
    {
        $supplier = Supplier::query()->find((int) ($args['supplier_id'] ?? 0));
        $supplierName = $supplier ? $supplier->name : "Supplier #{$args['supplier_id']}";
        $count = is_array($args['items'] ?? null) ? count($args['items']) : 0;

        return "Receive purchase from {$supplierName} ({$count} line item(s))";
    }

    /**
     * @param  array<string, mixed>  $args
     */
    private function summarizePriceChange(array $args): string
    {
        $variant = ProductVariant::query()->with('product:id,name')->find((int) ($args['variant_id'] ?? 0));
        $label = $variant ? "{$variant->product->name} ({$variant->flavor})" : "Variant #{$args['variant_id']}";
        $price = number_format((float) ($args['new_price'] ?? 0), 2);

        return "Change price of {$label} to PHP {$price}";
    }
}

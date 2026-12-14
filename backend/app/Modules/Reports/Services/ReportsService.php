<?php

namespace App\Modules\Reports\Services;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Expenses\Models\Expense;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\OrderItem;
use App\Modules\Settings\Models\Location;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ReportsService
{
    /**
     * @return list<string>
     */
    private function revenueStatuses(): array
    {
        return [OrderStatus::DELIVERED->value, OrderStatus::COMPLETED->value];
    }

    /**
     * @return array<string, mixed>
     */
    public function dashboardSummary(): array
    {
        $todayStart = now()->startOfDay();
        $locationId = Location::defaultId();

        $todayOrders = Order::query()
            ->whereIn('status', $this->revenueStatuses())
            ->whereNull('replaces_order_id')
            ->where('created_at', '>=', $todayStart);

        $todaySales = round((float) (clone $todayOrders)->sum('total'), 2);
        $todayOrdersCount = (clone $todayOrders)->count();

        $todayCogs = round((float) OrderItem::query()
            ->whereHas('order', fn ($q) => $q
                ->whereIn('status', $this->revenueStatuses())
                ->whereNull('replaces_order_id')
                ->where('created_at', '>=', $todayStart))
            ->sum(DB::raw('unit_cost * quantity')), 2);

        $todaySubtotalMinusDiscount = round((float) (clone $todayOrders)->sum(DB::raw('subtotal - discount')), 2);
        $todayGrossProfit = round($todaySubtotalMinusDiscount - $todayCogs, 2);
        $todayExpenses = round((float) Expense::query()
            ->where('location_id', $locationId)
            ->whereDate('expense_date', now()->toDateString())
            ->sum('amount'), 2);
        $todayNetProfit = round($todayGrossProfit - $todayExpenses, 2);

        $pendingOnlineOrders = Order::query()
            ->where('channel', 'online')
            ->whereIn('status', [
                OrderStatus::PLACED->value,
                OrderStatus::CONFIRMED->value,
                OrderStatus::OUT_FOR_DELIVERY->value,
                OrderStatus::READY_FOR_PICKUP->value,
            ])
            ->count();

        $lowStockItems = Inventory::query()
            ->with(['variant.product:id,name,brand'])
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($q) => $q
                ->whereNull('deleted_at')
                ->where('is_active', true)
                ->whereColumn('inventory.on_hand', '<=', 'product_variants.low_stock_threshold')
                ->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')->where('is_active', true)))
            ->orderBy('on_hand')
            ->limit(10)
            ->get();

        $totalAvailableUnits = (int) Inventory::query()
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($q) => $q->whereNull('deleted_at')->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')))
            ->sum(DB::raw('GREATEST(0, on_hand - reserved)'));

        $activeVariantsCount = ProductVariant::query()
            ->where('is_active', true)
            ->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')->where('is_active', true))
            ->count();

        $recentOrders = Order::query()
            ->with('items')
            ->orderByDesc('id')
            ->limit(8)
            ->get();

        return [
            'today_sales' => $todaySales,
            'today_gross_profit' => $todayGrossProfit,
            'today_expenses' => $todayExpenses,
            'today_net_profit' => $todayNetProfit,
            'today_orders_count' => $todayOrdersCount,
            'pending_online_orders' => $pendingOnlineOrders,
            'active_variants_count' => $activeVariantsCount,
            'total_available_units' => $totalAvailableUnits,
            'low_stock_count' => $lowStockItems->count(),
            'low_stock_items' => $lowStockItems,
            'recent_orders' => $recentOrders,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function salesAndProfit(string $period = 'daily', ?string $from = null, ?string $to = null): array
    {
        $end = $to ? Carbon::parse($to)->endOfDay() : now()->endOfDay();
        $start = match (true) {
            $from !== null => Carbon::parse($from)->startOfDay(),
            $period === 'monthly' => now()->subMonths(11)->startOfMonth(),
            $period === 'weekly' => now()->subWeeks(11)->startOfWeek(),
            default => now()->subDays(29)->startOfDay(),
        };

        $orders = Order::query()
            ->with('items')
            ->whereIn('status', $this->revenueStatuses())
            ->whereNull('replaces_order_id')
            ->whereBetween('created_at', [$start, $end])
            ->orderBy('created_at')
            ->get();

        $buckets = [];
        $totals = [
            'orders_count' => 0,
            'gross_sales' => 0.0,
            'discounts' => 0.0,
            'delivery_fees' => 0.0,
            'net_sales' => 0.0,
            'cogs' => 0.0,
            'gross_profit' => 0.0,
            'gross_margin_percent' => 0.0,
            'total_expenses' => 0.0,
            'net_profit' => 0.0,
            'net_margin_percent' => 0.0,
        ];

        $byChannel = [
            'online' => ['orders_count' => 0, 'net_sales' => 0.0, 'gross_profit' => 0.0],
            'pos' => ['orders_count' => 0, 'net_sales' => 0.0, 'gross_profit' => 0.0],
        ];

        foreach ($orders as $order) {
            $bucketKey = match ($period) {
                'monthly' => $order->created_at->format('Y-m'),
                'weekly' => $order->created_at->copy()->startOfWeek()->format('Y-m-d'),
                default => $order->created_at->format('Y-m-d'),
            };

            if (! isset($buckets[$bucketKey])) {
                $buckets[$bucketKey] = [
                    'period' => $bucketKey,
                    'orders_count' => 0,
                    'net_sales' => 0.0,
                    'cogs' => 0.0,
                    'gross_profit' => 0.0,
                    'expenses' => 0.0,
                    'net_profit' => 0.0,
                ];
            }

            $netProductSales = round((float) $order->subtotal - (float) $order->discount, 2);
            $orderCogs = round((float) $order->items->sum(fn ($i) => (float) $i->unit_cost * (int) $i->quantity), 2);
            $orderProfit = round($netProductSales - $orderCogs, 2);

            $buckets[$bucketKey]['orders_count']++;
            $buckets[$bucketKey]['net_sales'] = round($buckets[$bucketKey]['net_sales'] + $netProductSales, 2);
            $buckets[$bucketKey]['cogs'] = round($buckets[$bucketKey]['cogs'] + $orderCogs, 2);
            $buckets[$bucketKey]['gross_profit'] = round($buckets[$bucketKey]['gross_profit'] + $orderProfit, 2);

            $totals['orders_count']++;
            $totals['gross_sales'] = round($totals['gross_sales'] + (float) $order->subtotal, 2);
            $totals['discounts'] = round($totals['discounts'] + (float) $order->discount, 2);
            $totals['delivery_fees'] = round($totals['delivery_fees'] + (float) $order->delivery_fee, 2);
            $totals['net_sales'] = round($totals['net_sales'] + $netProductSales, 2);
            $totals['cogs'] = round($totals['cogs'] + $orderCogs, 2);
            $totals['gross_profit'] = round($totals['gross_profit'] + $orderProfit, 2);

            $ch = $order->channel === 'pos' ? 'pos' : 'online';
            $byChannel[$ch]['orders_count']++;
            $byChannel[$ch]['net_sales'] = round($byChannel[$ch]['net_sales'] + $netProductSales, 2);
            $byChannel[$ch]['gross_profit'] = round($byChannel[$ch]['gross_profit'] + $orderProfit, 2);
        }

        // Factor operating expenses into buckets and totals for true Net Profit
        $expenses = Expense::query()
            ->whereDate('expense_date', '>=', $start->toDateString())
            ->whereDate('expense_date', '<=', $end->toDateString())
            ->orderBy('expense_date')
            ->get();

        $expensesByCategory = [];
        foreach ($expenses as $expense) {
            $expDate = Carbon::parse($expense->expense_date);
            $bucketKey = match ($period) {
                'monthly' => $expDate->format('Y-m'),
                'weekly' => $expDate->copy()->startOfWeek()->format('Y-m-d'),
                default => $expDate->format('Y-m-d'),
            };

            if (! isset($buckets[$bucketKey])) {
                $buckets[$bucketKey] = [
                    'period' => $bucketKey,
                    'orders_count' => 0,
                    'net_sales' => 0.0,
                    'cogs' => 0.0,
                    'gross_profit' => 0.0,
                    'expenses' => 0.0,
                    'net_profit' => 0.0,
                ];
            }

            $amt = round((float) $expense->amount, 2);
            $buckets[$bucketKey]['expenses'] = round($buckets[$bucketKey]['expenses'] + $amt, 2);
            $totals['total_expenses'] = round($totals['total_expenses'] + $amt, 2);
            $expensesByCategory[$expense->category] = round(($expensesByCategory[$expense->category] ?? 0.0) + $amt, 2);
        }

        ksort($buckets);
        foreach ($buckets as &$b) {
            $b['net_profit'] = round($b['gross_profit'] - $b['expenses'], 2);
        }
        unset($b);

        $totals['net_profit'] = round($totals['gross_profit'] - $totals['total_expenses'], 2);
        $totals['gross_margin_percent'] = $totals['net_sales'] > 0
            ? round(($totals['gross_profit'] / $totals['net_sales']) * 100, 2)
            : 0.0;
        $totals['net_margin_percent'] = $totals['net_sales'] > 0
            ? round(($totals['net_profit'] / $totals['net_sales']) * 100, 2)
            : 0.0;

        return [
            'period' => $period,
            'from' => $start->toDateString(),
            'to' => $end->toDateString(),
            'totals' => $totals,
            'by_channel' => $byChannel,
            'expenses_by_category' => $expensesByCategory,
            'series' => array_values($buckets),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function bestSellers(int $days = 30, int $limit = 10): array
    {
        $since = now()->subDays($days)->startOfDay();

        $rows = OrderItem::query()
            ->select([
                'variant_id',
                DB::raw('MAX(product_name_snapshot) as product_name'),
                DB::raw('MAX(flavor_snapshot) as flavor'),
                DB::raw('MAX(sku_snapshot) as sku'),
                DB::raw('SUM(quantity) as units_sold'),
                DB::raw('SUM(line_total) as revenue'),
                DB::raw('SUM(unit_cost * quantity) as cogs'),
            ])
            ->whereHas('order', fn ($q) => $q
                ->whereIn('status', $this->revenueStatuses())
                ->whereNull('replaces_order_id')
                ->where('created_at', '>=', $since))
            ->groupBy('variant_id')
            ->orderByDesc('units_sold')
            ->limit($limit)
            ->get();

        return $rows->map(fn ($r) => [
            'variant_id' => (int) $r->variant_id,
            'product_name' => $r->product_name,
            'flavor' => $r->flavor,
            'sku' => $r->sku,
            'units_sold' => (int) $r->units_sold,
            'revenue' => round((float) $r->revenue, 2),
            'cogs' => round((float) $r->cogs, 2),
            'gross_profit' => round((float) $r->revenue - (float) $r->cogs, 2),
        ])->all();
    }
}

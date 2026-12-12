<?php

namespace App\Modules\POS\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Orders\Models\Order;
use App\Modules\Orders\Models\Payment;
use App\Modules\POS\Actions\CloseShiftAction;
use App\Modules\POS\Actions\CreatePosSaleAction;
use App\Modules\POS\Actions\OpenShiftAction;
use App\Modules\POS\Models\PosShift;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosController extends Controller
{
    public function currentShift(Request $request): JsonResponse
    {
        $shift = PosShift::query()
            ->where('user_id', $request->user()->id)
            ->where('location_id', Location::defaultId())
            ->whereNull('closed_at')
            ->first();

        $summary = null;
        if ($shift) {
            $ordersCount = Order::query()->where('pos_shift_id', $shift->id)->where('status', 'completed')->count();
            $totalSales = (float) Order::query()->where('pos_shift_id', $shift->id)->where('status', 'completed')->sum('total');
            $cashSales = (float) Payment::query()
                ->whereHas('order', fn ($q) => $q->where('pos_shift_id', $shift->id)->where('status', 'completed'))
                ->where('method', 'cash')
                ->where('status', 'paid')
                ->sum('amount');

            $summary = [
                'orders_count' => $ordersCount,
                'total_sales' => round($totalSales, 2),
                'cash_sales' => round($cashSales, 2),
                'expected_cash' => round((float) $shift->opening_cash + $cashSales, 2),
            ];
        }

        return response()->json([
            'shift' => $shift,
            'summary' => $summary,
        ]);
    }

    public function shifts(): JsonResponse
    {
        $shifts = PosShift::query()
            ->with('user:id,name')
            ->withCount('orders')
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json($shifts);
    }

    public function openShift(Request $request, OpenShiftAction $openShift): JsonResponse
    {
        $data = $request->validate([
            'opening_cash' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $shift = $openShift->execute(
            openingCash: (float) $data['opening_cash'],
            notes: $data['notes'] ?? null,
        );

        return response()->json(['data' => $shift], 201);
    }

    public function closeShift(Request $request, PosShift $shift, CloseShiftAction $closeShift): JsonResponse
    {
        $data = $request->validate([
            'counted_cash' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $closed = $closeShift->execute(
            shift: $shift,
            countedCash: (float) $data['counted_cash'],
            notes: $data['notes'] ?? null,
        );

        return response()->json(['data' => $closed]);
    }

    public function destroyShift(PosShift $shift, AuditLogger $auditLogger): JsonResponse
    {
        if ($shift->closed_at === null) {
            return response()->json([
                'message' => 'Close the active shift before deleting it.',
            ], 422);
        }

        $auditLogger->log('pos.shift_deleted', PosShift::class, $shift->id, [
            'opened_at' => $shift->opened_at?->toIso8601String(),
            'closed_at' => $shift->closed_at?->toIso8601String(),
            'opening_cash' => $shift->opening_cash,
            'variance' => $shift->variance,
        ]);

        $shift->delete();

        return response()->json(['message' => 'Shift record deleted.']);
    }

    public function createSale(Request $request, CreatePosSaleAction $createSale): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'discount_type' => ['nullable', 'in:fixed,percent'],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:32'],
            'notes' => ['nullable', 'string', 'max:500'],
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.method' => ['required', 'in:cash,gcash,maya,bank_transfer'],
            'payments.*.amount' => ['required', 'numeric', 'min:0.01'],
            'payments.*.reference_number' => ['nullable', 'string', 'max:100'],
        ]);

        $order = $createSale->execute(
            items: $data['items'],
            payments: $data['payments'],
            discountType: $data['discount_type'] ?? null,
            discountValue: isset($data['discount_value']) ? (float) $data['discount_value'] : null,
            customerName: $data['customer_name'] ?? null,
            customerPhone: $data['customer_phone'] ?? null,
            notes: $data['notes'] ?? null,
        );

        return response()->json(['data' => $order], 201);
    }
}

<?php

namespace App\Modules\POS\Actions;

use App\Modules\Orders\Models\Payment;
use App\Modules\POS\Models\PosShift;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Validation\ValidationException;

class CloseShiftAction
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function execute(PosShift $shift, float $countedCash, ?string $notes = null, ?int $userId = null): PosShift
    {
        if ($shift->closed_at !== null) {
            throw ValidationException::withMessages([
                'shift' => ['This shift is already closed.'],
            ]);
        }

        $cashSales = (float) Payment::query()
            ->whereHas('order', fn ($q) => $q->where('pos_shift_id', $shift->id)->where('status', 'completed'))
            ->where('method', 'cash')
            ->where('status', 'paid')
            ->sum('amount');

        $expectedCash = round((float) $shift->opening_cash + $cashSales, 2);
        $counted = round($countedCash, 2);
        $variance = round($counted - $expectedCash, 2);

        $shift->update([
            'expected_cash' => $expectedCash,
            'counted_cash' => $counted,
            'variance' => $variance,
            'notes' => $notes ?? $shift->notes,
            'closed_at' => now(),
        ]);

        $this->auditLogger->log('pos.shift.closed', PosShift::class, $shift->id, [
            'opening_cash' => $shift->opening_cash,
            'cash_sales' => $cashSales,
            'expected_cash' => $expectedCash,
            'counted_cash' => $counted,
            'variance' => $variance,
        ], $userId);

        return $shift->fresh();
    }
}

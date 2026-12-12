<?php

namespace App\Modules\POS\Actions;

use App\Modules\POS\Models\PosShift;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Validation\ValidationException;

class OpenShiftAction
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function execute(float $openingCash, ?string $notes = null, ?int $userId = null, ?int $locationId = null): PosShift
    {
        $uid = $userId ?? (int) auth()->id();
        $locId = $locationId ?? Location::defaultId();

        $existing = PosShift::query()
            ->where('user_id', $uid)
            ->where('location_id', $locId)
            ->whereNull('closed_at')
            ->first();

        if ($existing) {
            throw ValidationException::withMessages([
                'shift' => ['You already have an open POS shift. Close it before opening a new one.'],
            ]);
        }

        $shift = PosShift::query()->create([
            'user_id' => $uid,
            'location_id' => $locId,
            'opening_cash' => round($openingCash, 2),
            'notes' => $notes,
            'opened_at' => now(),
        ]);

        $this->auditLogger->log('pos.shift.opened', PosShift::class, $shift->id, [
            'opening_cash' => $shift->opening_cash,
        ], $uid);

        return $shift;
    }
}

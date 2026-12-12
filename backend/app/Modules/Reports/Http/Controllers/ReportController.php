<?php

namespace App\Modules\Reports\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Reports\Services\ReportsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function dashboard(ReportsService $reports): JsonResponse
    {
        return response()->json(['data' => $reports->dashboardSummary()]);
    }

    public function salesAndProfit(Request $request, ReportsService $reports): JsonResponse
    {
        $data = $request->validate([
            'period' => ['sometimes', 'in:daily,weekly,monthly'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        return response()->json([
            'data' => $reports->salesAndProfit(
                period: $data['period'] ?? 'daily',
                from: $data['from'] ?? null,
                to: $data['to'] ?? null,
            ),
        ]);
    }

    public function bestSellers(Request $request, ReportsService $reports): JsonResponse
    {
        $days = max(1, min(365, $request->integer('days', 30)));
        $limit = max(1, min(50, $request->integer('limit', 10)));

        return response()->json([
            'data' => $reports->bestSellers($days, $limit),
        ]);
    }
}

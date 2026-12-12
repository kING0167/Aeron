<?php

namespace App\Modules\Expenses\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Expenses\Models\Expense;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $baseQuery = Expense::query()
            ->with('recorder:id,name')
            ->when($request->filled('category'), fn ($q) => $q->where('category', $request->string('category')->toString()))
            ->when($request->filled('from'), fn ($q) => $q->whereDate('expense_date', '>=', $request->string('from')->toString()))
            ->when($request->filled('to'), fn ($q) => $q->whereDate('expense_date', '<=', $request->string('to')->toString()))
            ->when($request->filled('search'), function ($q) use ($request): void {
                $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
                $q->where(function ($inner) use ($term): void {
                    $inner->whereRaw('LOWER(description) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(COALESCE(reference_number, \'\')) LIKE ?', [$term]);
                });
            });

        $totalAmount = round((float) (clone $baseQuery)->sum('amount'), 2);
        $byCategory = (clone $baseQuery)
            ->selectRaw('category, COUNT(*) as count, COALESCE(SUM(amount), 0) as total')
            ->groupBy('category')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row) => [
                'category' => $row->category,
                'count' => (int) $row->count,
                'total' => round((float) $row->total, 2),
            ])
            ->values();

        $paginated = $baseQuery
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 30));

        return response()->json([
            ...$paginated->toArray(),
            'summary' => [
                'total_amount' => $totalAmount,
                'count' => $paginated->total(),
                'by_category' => $byCategory,
            ],
        ]);
    }

    public function store(Request $request, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'category' => ['required', 'string', Rule::in(Expense::CATEGORIES)],
            'description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:9999999.99'],
            'payment_method' => ['sometimes', 'string', 'in:cash,gcash,maya,bank_transfer'],
            'expense_date' => ['required', 'date'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $expense = Expense::query()->create([
            'location_id' => Location::defaultId(),
            'category' => $data['category'],
            'description' => trim($data['description']),
            'amount' => round((float) $data['amount'], 2),
            'payment_method' => $data['payment_method'] ?? 'cash',
            'expense_date' => $data['expense_date'],
            'reference_number' => isset($data['reference_number']) ? trim($data['reference_number']) ?: null : null,
            'notes' => isset($data['notes']) ? trim($data['notes']) ?: null : null,
            'recorded_by' => $request->user()?->id,
        ]);

        $auditLogger->log('expenses.created', Expense::class, $expense->id, [
            'category' => $expense->category,
            'description' => $expense->description,
            'amount' => $expense->amount,
            'expense_date' => $expense->expense_date?->toDateString(),
        ]);

        return response()->json(['data' => $expense->load('recorder:id,name')], 201);
    }

    public function update(Request $request, Expense $expense, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'category' => ['sometimes', 'string', Rule::in(Expense::CATEGORIES)],
            'description' => ['sometimes', 'string', 'max:255'],
            'amount' => ['sometimes', 'numeric', 'min:0.01', 'max:9999999.99'],
            'payment_method' => ['sometimes', 'string', 'in:cash,gcash,maya,bank_transfer'],
            'expense_date' => ['sometimes', 'date'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (isset($data['description'])) {
            $data['description'] = trim($data['description']);
        }
        if (isset($data['amount'])) {
            $data['amount'] = round((float) $data['amount'], 2);
        }

        $expense->update($data);

        $auditLogger->log('expenses.updated', Expense::class, $expense->id, [
            'category' => $expense->category,
            'description' => $expense->description,
            'amount' => $expense->amount,
        ]);

        return response()->json(['data' => $expense->fresh('recorder:id,name')]);
    }

    public function destroy(Expense $expense, AuditLogger $auditLogger): JsonResponse
    {
        $auditLogger->log('expenses.deleted', Expense::class, $expense->id, [
            'category' => $expense->category,
            'description' => $expense->description,
            'amount' => $expense->amount,
        ]);

        $expense->delete();

        return response()->json(['message' => 'Expense record deleted.']);
    }
}

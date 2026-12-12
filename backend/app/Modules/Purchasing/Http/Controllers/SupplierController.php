<?php

namespace App\Modules\Purchasing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Purchasing\Models\Supplier;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $suppliers = Supplier::query()
            ->withCount('purchases')
            ->when($request->boolean('active_only'), fn ($q) => $q->where('is_active', true))
            ->orderBy('name')
            ->get();

        return response()->json(['data' => $suppliers]);
    }

    public function store(Request $request, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $supplier = Supplier::query()->create($data);
        $auditLogger->log('purchasing.supplier.created', Supplier::class, $supplier->id, ['name' => $supplier->name]);

        return response()->json(['data' => $supplier], 201);
    }

    public function update(Request $request, Supplier $supplier, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $supplier->update($data);
        $auditLogger->log('purchasing.supplier.updated', Supplier::class, $supplier->id, $data);

        return response()->json(['data' => $supplier]);
    }

    public function destroy(Supplier $supplier, AuditLogger $auditLogger): JsonResponse
    {
        if ($supplier->purchases()->exists()) {
            $supplier->update(['is_active' => false]);

            return response()->json(['message' => 'Supplier deactivated because it has purchase history.']);
        }

        $id = $supplier->id;
        $supplier->delete();
        $auditLogger->log('purchasing.supplier.deleted', Supplier::class, $id);

        return response()->json(['message' => 'Supplier deleted.']);
    }
}

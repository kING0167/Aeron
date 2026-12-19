<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $locationId = $request->integer('location_id', Location::defaultId());

        $query = Inventory::query()
            ->with(['variant.product.category:id,name', 'location:id,name,code'])
            ->where('location_id', $locationId)
            ->whereHas('variant', fn ($q) => $q->whereNull('deleted_at')->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')));

        if ($request->filled('search')) {
            $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
            $query->whereHas('variant', function ($vq) use ($term): void {
                $vq->whereRaw('LOWER(flavor) LIKE ? OR LOWER(sku) LIKE ?', [$term, $term])
                    ->orWhereHas('product', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ? OR LOWER(COALESCE(brand, \'\')) LIKE ?', [$term, $term]));
            });
        }

        if ($request->boolean('low_stock_only')) {
            $query->whereHas('variant', function ($vq): void {
                $vq->whereColumn('inventory.on_hand', '<=', 'product_variants.low_stock_threshold');
            });
        }

        $items = $query->orderBy('id')->get();

        return response()->json(['data' => $items]);
    }

    public function archived(Request $request): JsonResponse
    {
        $locationId = $request->integer('location_id', Location::defaultId());

        $query = ProductVariant::withTrashed()
            ->with([
                'product' => fn ($pq) => $pq->withTrashed()->with('category:id,name'),
                'inventories' => fn ($iq) => $iq->where('location_id', $locationId),
            ])
            ->where(function ($q): void {
                $q->whereNotNull('deleted_at')
                    ->orWhereHas('product', fn ($pq) => $pq->onlyTrashed());
            });

        if ($request->filled('search')) {
            $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
            $query->where(function ($vq) use ($term): void {
                $vq->whereRaw('LOWER(flavor) LIKE ? OR LOWER(sku) LIKE ?', [$term, $term])
                    ->orWhereHas('product', fn ($pq) => $pq->withTrashed()->whereRaw('LOWER(name) LIKE ? OR LOWER(COALESCE(brand, \'\')) LIKE ?', [$term, $term]));
            });
        }

        $variants = $query
            ->orderByDesc('deleted_at')
            ->orderByDesc('updated_at')
            ->get();

        $rows = $variants->map(function (ProductVariant $variant) use ($locationId): array {
            $inv = $variant->inventories->first();
            $onHand = (int) ($inv?->on_hand ?? 0);
            $reserved = (int) ($inv?->reserved ?? 0);
            $archivedAt = $variant->deleted_at ?? $variant->product?->deleted_at;

            return [
                'id' => (int) ($inv?->id ?? $variant->id),
                'variant_id' => $variant->id,
                'location_id' => $locationId,
                'on_hand' => $onHand,
                'reserved' => $reserved,
                'available' => max(0, $onHand - $reserved),
                'archived_at' => $archivedAt?->toISOString(),
                'product_archived' => (bool) $variant->product?->trashed(),
                'variant' => [
                    'id' => $variant->id,
                    'product_id' => $variant->product_id,
                    'flavor' => $variant->flavor,
                    'sku' => $variant->sku,
                    'price' => $variant->price,
                    'cost_price' => $variant->cost_price,
                    'low_stock_threshold' => $variant->low_stock_threshold,
                    'is_active' => $variant->is_active,
                    'product' => $variant->product,
                ],
            ];
        })->values();

        return response()->json(['data' => $rows]);
    }

    public function lowStock(Request $request): JsonResponse
    {
        $locationId = $request->integer('location_id', Location::defaultId());

        $items = Inventory::query()
            ->with(['variant.product.category:id,name'])
            ->where('location_id', $locationId)
            ->whereHas('variant', function ($vq): void {
                $vq->whereNull('deleted_at')
                    ->where('is_active', true)
                    ->whereColumn('inventory.on_hand', '<=', 'product_variants.low_stock_threshold')
                    ->whereHas('product', fn ($pq) => $pq->whereNull('deleted_at')->where('is_active', true));
            })
            ->orderBy('on_hand')
            ->get();

        return response()->json(['data' => $items]);
    }

    public function movements(Request $request): JsonResponse
    {
        $movements = StockMovement::query()
            ->with([
                'variant' => fn ($q) => $q->withTrashed()->with(['product' => fn ($pq) => $pq->withTrashed()->select('id', 'name', 'brand')]),
                'user:id,name',
                'location:id,name',
            ])
            ->when($request->filled('variant_id'), fn ($q) => $q->where('variant_id', $request->integer('variant_id')))
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->string('type')->toString()))
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 30));

        return response()->json($movements);
    }

    public function destroyMovement(StockMovement $movement, AuditLogger $auditLogger): JsonResponse
    {
        $id = $movement->id;
        $meta = [
            'variant_id' => $movement->variant_id,
            'type' => $movement->type,
            'quantity' => $movement->quantity,
            'reason' => $movement->reason,
        ];
        $movement->delete();

        $auditLogger->log('inventory.movement.deleted', StockMovement::class, $id, $meta);

        return response()->json(['message' => 'Stock movement deleted.']);
    }

    public function adjust(
        Request $request,
        RecordStockMovementAction $recordStockMovement,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $data = $request->validate([
            'variant_id' => ['required', 'integer', 'exists:product_variants,id'],
            'quantity' => ['required', 'integer', 'not_in:0'],
            'reason' => ['required', 'string', 'max:255'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
        ]);

        $movement = $recordStockMovement->execute(
            variantId: (int) $data['variant_id'],
            type: StockMovementType::ADJUSTMENT,
            quantity: (int) $data['quantity'],
            unitCost: isset($data['unit_cost']) ? (float) $data['unit_cost'] : null,
            reason: $data['reason'],
            checkAvailable: $data['quantity'] < 0,
        );

        $auditLogger->log('inventory.adjusted', StockMovement::class, $movement->id, [
            'variant_id' => $movement->variant_id,
            'quantity' => $movement->quantity,
            'balance_after' => $movement->balance_after,
            'reason' => $data['reason'],
        ]);

        return response()->json([
            'data' => $movement->load(['variant.product:id,name', 'variant.inventory']),
        ], 201);
    }
}

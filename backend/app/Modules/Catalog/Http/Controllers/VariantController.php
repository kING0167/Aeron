<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class VariantController extends Controller
{
    public function store(Request $request, Product $product, SettingsService $settings, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'flavor' => [
                'required',
                'string',
                'max:100',
                Rule::unique('product_variants', 'flavor')->where('product_id', $product->id),
            ],
            'sku' => ['nullable', 'string', 'max:64', 'unique:product_variants,sku'],
            'price' => ['required', 'numeric', 'min:0'],
            'cost_price' => ['sometimes', 'numeric', 'min:0'],
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $sku = ! empty($data['sku'])
            ? strtoupper(trim($data['sku']))
            : strtoupper(Str::slug($product->name.'-'.$data['flavor'], '-')).'-'.strtoupper(Str::random(4));

        $variant = ProductVariant::query()->create([
            'product_id' => $product->id,
            'flavor' => trim($data['flavor']),
            'sku' => $sku,
            'price' => round((float) $data['price'], 2),
            'cost_price' => round((float) ($data['cost_price'] ?? 0), 2),
            'low_stock_threshold' => (int) ($data['low_stock_threshold'] ?? $settings->getInt('default_low_stock_threshold', 5)),
            'is_active' => $data['is_active'] ?? true,
        ]);

        Inventory::query()->firstOrCreate(
            ['variant_id' => $variant->id, 'location_id' => Location::defaultId()],
            ['on_hand' => 0, 'reserved' => 0],
        );

        $auditLogger->log('catalog.variant.created', ProductVariant::class, $variant->id, [
            'product_id' => $product->id,
            'flavor' => $variant->flavor,
            'price' => $variant->price,
        ]);

        return response()->json(['data' => $variant->load('inventory')], 201);
    }

    public function update(Request $request, ProductVariant $variant, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'flavor' => [
                'sometimes',
                'string',
                'max:100',
                Rule::unique('product_variants', 'flavor')
                    ->where('product_id', $variant->product_id)
                    ->ignore($variant->id),
            ],
            'sku' => ['sometimes', 'string', 'max:64', Rule::unique('product_variants', 'sku')->ignore($variant->id)],
            'price' => ['sometimes', 'numeric', 'min:0'],
            'cost_price' => ['sometimes', 'numeric', 'min:0'],
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $oldPrice = $variant->price;
        $variant->update($data);

        $auditLogger->log('catalog.variant.updated', ProductVariant::class, $variant->id, [
            'old_price' => $oldPrice,
            'changes' => $data,
        ]);

        return response()->json(['data' => $variant->fresh()->load('inventory')]);
    }

    public function destroy(ProductVariant $variant, AuditLogger $auditLogger): JsonResponse
    {
        $variant->update(['is_active' => false]);
        $variant->delete();

        $auditLogger->log('catalog.variant.archived', ProductVariant::class, $variant->id, [
            'sku' => $variant->sku,
        ]);

        return response()->json(['message' => 'Variant archived.']);
    }
}

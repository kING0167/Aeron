<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Settings\Models\Location;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ProductController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $locationId = Location::defaultId();

        $products = Product::query()
            ->with([
                'category:id,name,slug',
                'variants' => fn ($q) => $q->orderBy('flavor')->with([
                    'inventory' => fn ($iq) => $iq->where('location_id', $locationId),
                ]),
            ])
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', $request->integer('category_id')))
            ->when($request->filled('search'), function ($q) use ($request): void {
                $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
                $q->where(function ($inner) use ($term): void {
                    $inner->whereRaw('LOWER(name) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(COALESCE(brand, \'\')) LIKE ?', [$term])
                        ->orWhereHas('variants', fn ($vq) => $vq->whereRaw('LOWER(flavor) LIKE ? OR LOWER(sku) LIKE ?', [$term, $term]));
                });
            })
            ->when($request->has('is_active'), fn ($q) => $q->where('is_active', $request->boolean('is_active')))
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $products]);
    }

    public function show(Product $product): JsonResponse
    {
        $locationId = Location::defaultId();

        $product->load([
            'category:id,name,slug',
            'variants' => fn ($q) => $q->orderBy('flavor')->with([
                'inventory' => fn ($iq) => $iq->where('location_id', $locationId),
            ]),
        ]);

        return response()->json(['data' => $product]);
    }

    public function store(
        Request $request,
        SettingsService $settings,
        AuditLogger $auditLogger,
        RecordStockMovementAction $recordStockMovement,
    ): JsonResponse
    {
        $data = $request->validate([
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:160'],
            'brand' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_device' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            'model_3d' => ['nullable', 'file', 'max:25600', function (string $attr, mixed $value, \Closure $fail): void {
                if ($value && ! in_array(strtolower($value->getClientOriginalExtension()), ['glb', 'gltf'], true)) {
                    $fail('The 3D model must be a .glb or .gltf file.');
                }
            }],
            'variants' => ['required', 'array', 'min:1'],
            'variants.*.flavor' => ['required', 'string', 'max:100'],
            'variants.*.sku' => ['nullable', 'string', 'max:64', 'distinct'],
            'variants.*.price' => ['required', 'numeric', 'min:0'],
            'variants.*.cost_price' => ['sometimes', 'numeric', 'min:0'],
            'variants.*.initial_stock' => ['sometimes', 'integer', 'min:0'],
            'variants.*.low_stock_threshold' => ['sometimes', 'integer', 'min:0'],
            'variants.*.is_active' => ['sometimes', 'boolean'],
        ]);

        $locationId = Location::defaultId();
        $defaultThreshold = $settings->getInt('default_low_stock_threshold', 5);

        $imagePath = null;
        if ($request->hasFile('image')) {
            $imagePath = $request->file('image')->store('products', 'public');
        }

        $model3dPath = null;
        if ($request->hasFile('model_3d')) {
            $ext = strtolower($request->file('model_3d')->getClientOriginalExtension()) ?: 'glb';
            $model3dPath = $request->file('model_3d')->storeAs('models', Str::uuid().'.'.$ext, 'public');
        }

        $product = DB::transaction(function () use ($data, $imagePath, $model3dPath, $locationId, $defaultThreshold, $recordStockMovement): Product {
            $baseSlug = Str::slug($data['name']);
            $slug = $baseSlug;
            $counter = 1;
            while (Product::withTrashed()->where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-{$counter}";
                $counter++;
            }

            $product = Product::query()->create([
                'category_id' => $data['category_id'],
                'name' => $data['name'],
                'slug' => $slug,
                'brand' => $data['brand'] ?? null,
                'description' => $data['description'] ?? null,
                'image_path' => $imagePath,
                'model_3d_path' => $model3dPath,
                'is_device' => $data['is_device'] ?? false,
                'is_active' => $data['is_active'] ?? true,
            ]);

            foreach ($data['variants'] as $variantInput) {
                $sku = ! empty($variantInput['sku'])
                    ? strtoupper(trim($variantInput['sku']))
                    : strtoupper(Str::slug($product->name.'-'.$variantInput['flavor'], '-')).'-'.strtoupper(Str::random(4));

                $variant = ProductVariant::query()->create([
                    'product_id' => $product->id,
                    'flavor' => trim($variantInput['flavor']),
                    'sku' => $sku,
                    'price' => round((float) $variantInput['price'], 2),
                    'cost_price' => round((float) ($variantInput['cost_price'] ?? 0), 2),
                    'low_stock_threshold' => (int) ($variantInput['low_stock_threshold'] ?? $defaultThreshold),
                    'is_active' => $variantInput['is_active'] ?? true,
                ]);

                Inventory::query()->firstOrCreate(
                    ['variant_id' => $variant->id, 'location_id' => $locationId],
                    ['on_hand' => 0, 'reserved' => 0],
                );

                $initialStock = (int) ($variantInput['initial_stock'] ?? 0);
                if ($initialStock > 0) {
                    $recordStockMovement->execute(
                        variantId: $variant->id,
                        type: StockMovementType::ADJUSTMENT,
                        quantity: $initialStock,
                        locationId: $locationId,
                        unitCost: (float) $variant->cost_price,
                        referenceType: ProductVariant::class,
                        referenceId: $variant->id,
                        reason: 'Initial opening stock',
                    );
                }
            }

            return $product;
        });

        $auditLogger->log('catalog.product.created', Product::class, $product->id, [
            'name' => $product->name,
            'variants_count' => count($data['variants']),
        ]);

        return response()->json([
            'data' => $product->load(['category:id,name,slug', 'variants.inventory']),
        ], 201);
    }

    public function update(Request $request, Product $product, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'name' => ['sometimes', 'string', 'max:160'],
            'brand' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_device' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            'model_3d' => ['nullable', 'file', 'max:25600', function (string $attr, mixed $value, \Closure $fail): void {
                if ($value && ! in_array(strtolower($value->getClientOriginalExtension()), ['glb', 'gltf'], true)) {
                    $fail('The 3D model must be a .glb or .gltf file.');
                }
            }],
            'remove_model_3d' => ['sometimes', 'boolean'],
        ]);

        if ($request->hasFile('image')) {
            if ($product->image_path) {
                Storage::disk('public')->delete($product->image_path);
            }
            $data['image_path'] = $request->file('image')->store('products', 'public');
        }
        unset($data['image']);

        if ($request->boolean('remove_model_3d') && ! $request->hasFile('model_3d')) {
            if ($product->model_3d_path) {
                Storage::disk('public')->delete($product->model_3d_path);
            }
            $data['model_3d_path'] = null;
        }

        if ($request->hasFile('model_3d')) {
            if ($product->model_3d_path) {
                Storage::disk('public')->delete($product->model_3d_path);
            }
            $ext = strtolower($request->file('model_3d')->getClientOriginalExtension()) ?: 'glb';
            $data['model_3d_path'] = $request->file('model_3d')->storeAs('models', Str::uuid().'.'.$ext, 'public');
        }
        unset($data['model_3d'], $data['remove_model_3d']);

        $product->update($data);
        $auditLogger->log('catalog.product.updated', Product::class, $product->id, $data);

        return response()->json([
            'data' => $product->fresh()->load(['category:id,name,slug', 'variants.inventory']),
        ]);
    }

    public function destroy(Product $product, AuditLogger $auditLogger): JsonResponse
    {
        $product->variants()->update(['is_active' => false]);
        $product->variants()->delete();
        $product->update(['is_active' => false]);
        $product->delete();

        $auditLogger->log('catalog.product.archived', Product::class, $product->id, ['name' => $product->name]);

        return response()->json(['message' => 'Product archived.']);
    }
}

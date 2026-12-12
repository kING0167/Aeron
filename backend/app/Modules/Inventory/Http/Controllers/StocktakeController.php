<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Actions\CreateStocktakeAction;
use App\Modules\Inventory\Models\Stocktake;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StocktakeController extends Controller
{
    public function index(): JsonResponse
    {
        $stocktakes = Stocktake::query()
            ->with(['user:id,name', 'location:id,name'])
            ->withCount('items')
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json($stocktakes);
    }

    public function show(Stocktake $stocktake): JsonResponse
    {
        return response()->json([
            'data' => $stocktake->load(['items.variant.product:id,name,brand', 'user:id,name']),
        ]);
    }

    public function store(Request $request, CreateStocktakeAction $createStocktake): JsonResponse
    {
        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'distinct', 'exists:product_variants,id'],
            'items.*.counted_quantity' => ['required', 'integer', 'min:0'],
        ]);

        $stocktake = $createStocktake->execute(
            counts: $data['items'],
            notes: $data['notes'] ?? null,
        );

        return response()->json(['data' => $stocktake], 201);
    }
}

<?php

use App\Modules\Auth\Http\Controllers\AuthController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('/health', function () {
        DB::connection()->getPdo();

        return response()->json([
            'status' => 'ok',
            'service' => config('app.name'),
            'database' => DB::connection()->getDriverName(),
            'timestamp' => now()->toIso8601String(),
        ]);
    });

    Route::prefix('auth')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });
    });

    Route::prefix('admin')->middleware(['auth:sanctum', 'role:owner|staff|cashier'])->group(function (): void {
        Route::get('/ping', function () {
            return response()->json([
                'status' => 'authorized',
                'user' => request()->user()->email,
            ]);
        });
    });
});

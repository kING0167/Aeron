<?php

use App\Modules\AI\Http\Controllers\AiController;
use App\Modules\Auth\Http\Controllers\AuthController;
use App\Modules\Catalog\Http\Controllers\CategoryController;
use App\Modules\Catalog\Http\Controllers\ProductController;
use App\Modules\Catalog\Http\Controllers\VariantController;
use App\Modules\Customers\Http\Controllers\CustomerController;
use App\Modules\Expenses\Http\Controllers\ExpenseController;
use App\Modules\Inventory\Http\Controllers\InventoryController;
use App\Modules\Inventory\Http\Controllers\StocktakeController;
use App\Modules\Notifications\Http\Controllers\AdminNotificationController;
use App\Modules\Notifications\Http\Controllers\PushSubscriptionController;
use App\Modules\Notifications\Http\Controllers\SmsLogController;
use App\Modules\Orders\Http\Controllers\AdminOrderController;
use App\Modules\Orders\Http\Controllers\StorefrontController;
use App\Modules\POS\Http\Controllers\PosController;
use App\Modules\Purchasing\Http\Controllers\PurchaseController;
use App\Modules\Purchasing\Http\Controllers\SupplierController;
use App\Modules\Reports\Http\Controllers\ReportController;
use App\Modules\Settings\Http\Controllers\SettingsController;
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

    // Public Storefront API (Guest checkout, RA 11900 age check, order tracking)
    Route::prefix('storefront')->group(function (): void {
        Route::get('/settings', [SettingsController::class, 'publicSettings']);
        Route::get('/catalog', [StorefrontController::class, 'catalog']);
        Route::post('/checkout', [StorefrontController::class, 'checkout'])->middleware('throttle:20,1');
        Route::get('/orders/lookup', [StorefrontController::class, 'trackByLookup'])->middleware('throttle:30,1');
        Route::get('/orders/{trackingToken}', [StorefrontController::class, 'trackByToken']);
        Route::post('/orders/{trackingToken}/cancel', [StorefrontController::class, 'cancelByToken'])->middleware('throttle:15,1');
        Route::get('/orders/{trackingToken}/location', [StorefrontController::class, 'deliveryLocation']);
        Route::post('/sms/opt-out', [CustomerController::class, 'optOutByPhone'])->middleware('throttle:15,1');
    });

    // Auth API
    Route::prefix('auth')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });
    });

    // Admin & POS API
    Route::prefix('admin')->middleware(['auth:sanctum', 'role:owner|staff|cashier'])->group(function (): void {
        Route::get('/ping', function () {
            return response()->json([
                'status' => 'authorized',
                'user' => request()->user()->email,
            ]);
        });

        // In-App Admin Notifications & Live Sidebar Badges
        Route::prefix('notifications')->group(function (): void {
            Route::get('/', [AdminNotificationController::class, 'index']);
            Route::post('/read-all', [AdminNotificationController::class, 'markAllRead']);
            Route::delete('/clear-read', [AdminNotificationController::class, 'clearRead']);
            Route::post('/{notification}/read', [AdminNotificationController::class, 'markRead']);
            Route::delete('/{notification}', [AdminNotificationController::class, 'destroy']);
        });

        // PWA Web Push Subscriptions (iPhone Home Screen & Desktop Alerts)
        Route::prefix('push')->group(function (): void {
            Route::get('/status', [PushSubscriptionController::class, 'status']);
            Route::post('/subscribe', [PushSubscriptionController::class, 'subscribe']);
            Route::post('/unsubscribe', [PushSubscriptionController::class, 'unsubscribe']);
            Route::post('/test', [PushSubscriptionController::class, 'test']);
        });

        // Dashboard & Reports
        Route::get('/dashboard', [ReportController::class, 'dashboard'])->middleware('permission:reports.view|pos.sell|orders.view');
        Route::prefix('reports')->middleware('permission:reports.view')->group(function (): void {
            Route::get('/sales-profit', [ReportController::class, 'salesAndProfit']);
            Route::get('/best-sellers', [ReportController::class, 'bestSellers']);
        });

        // Operating Expenses
        Route::prefix('expenses')->middleware('permission:reports.view')->group(function (): void {
            Route::get('/', [ExpenseController::class, 'index']);
            Route::post('/', [ExpenseController::class, 'store']);
            Route::put('/{expense}', [ExpenseController::class, 'update']);
            Route::delete('/{expense}', [ExpenseController::class, 'destroy']);
        });

        // Catalog
        Route::get('/categories', [CategoryController::class, 'index'])->middleware('permission:catalog.view');
        Route::post('/categories', [CategoryController::class, 'store'])->middleware('permission:catalog.manage');
        Route::put('/categories/{category}', [CategoryController::class, 'update'])->middleware('permission:catalog.manage');
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])->middleware('permission:catalog.manage');

        Route::get('/products', [ProductController::class, 'index'])->middleware('permission:catalog.view');
        Route::get('/products/{product}', [ProductController::class, 'show'])->middleware('permission:catalog.view');
        Route::post('/products', [ProductController::class, 'store'])->middleware('permission:catalog.manage');
        Route::post('/products/{product}', [ProductController::class, 'update'])->middleware('permission:catalog.manage'); // multipart support
        Route::put('/products/{product}', [ProductController::class, 'update'])->middleware('permission:catalog.manage');
        Route::delete('/products/{product}', [ProductController::class, 'destroy'])->middleware('permission:catalog.manage');

        Route::post('/products/{product}/variants', [VariantController::class, 'store'])->middleware('permission:catalog.manage');
        Route::put('/variants/{variant}', [VariantController::class, 'update'])->middleware('permission:catalog.manage');
        Route::delete('/variants/{variant}', [VariantController::class, 'destroy'])->middleware('permission:catalog.manage');
        Route::post('/variants/{variantId}/restore', [VariantController::class, 'restore'])->whereNumber('variantId')->middleware('permission:catalog.manage|inventory.adjust');
        Route::delete('/variants/{variantId}/force', [VariantController::class, 'forceDestroy'])->whereNumber('variantId')->middleware('permission:catalog.manage|inventory.adjust');

        // Inventory & Stocktakes
        Route::get('/inventory', [InventoryController::class, 'index'])->middleware('permission:inventory.view');
        Route::get('/inventory/archived', [InventoryController::class, 'archived'])->middleware('permission:inventory.view');
        Route::get('/inventory/low-stock', [InventoryController::class, 'lowStock'])->middleware('permission:inventory.view');
        Route::get('/inventory/movements', [InventoryController::class, 'movements'])->middleware('permission:inventory.view');
        Route::delete('/inventory/movements/{movement}', [InventoryController::class, 'destroyMovement'])->middleware('permission:inventory.adjust');
        Route::post('/inventory/adjust', [InventoryController::class, 'adjust'])->middleware('permission:inventory.adjust');

        Route::get('/stocktakes', [StocktakeController::class, 'index'])->middleware('permission:inventory.view');
        Route::get('/stocktakes/{stocktake}', [StocktakeController::class, 'show'])->middleware('permission:inventory.view');
        Route::post('/stocktakes', [StocktakeController::class, 'store'])->middleware('permission:inventory.stocktake');
        Route::delete('/stocktakes/{stocktake}', [StocktakeController::class, 'destroy'])->middleware('permission:inventory.stocktake');

        // Suppliers & Purchases
        Route::get('/suppliers', [SupplierController::class, 'index'])->middleware('permission:purchasing.view');
        Route::post('/suppliers', [SupplierController::class, 'store'])->middleware('permission:purchasing.manage');
        Route::put('/suppliers/{supplier}', [SupplierController::class, 'update'])->middleware('permission:purchasing.manage');
        Route::delete('/suppliers/{supplier}', [SupplierController::class, 'destroy'])->middleware('permission:purchasing.manage');

        Route::get('/purchases', [PurchaseController::class, 'index'])->middleware('permission:purchasing.view');
        Route::get('/purchases/{purchase}', [PurchaseController::class, 'show'])->middleware('permission:purchasing.view');
        Route::post('/purchases', [PurchaseController::class, 'store'])->middleware('permission:purchasing.manage');
        Route::delete('/purchases/{purchase}', [PurchaseController::class, 'destroy'])->middleware('permission:purchasing.manage');

        // POS
        Route::prefix('pos')->group(function (): void {
            Route::get('/shift/current', [PosController::class, 'currentShift'])->middleware('permission:pos.shifts|pos.sell');
            Route::get('/shifts', [PosController::class, 'shifts'])->middleware('permission:pos.shifts');
            Route::post('/shifts/open', [PosController::class, 'openShift'])->middleware('permission:pos.shifts');
            Route::post('/shifts/{shift}/close', [PosController::class, 'closeShift'])->middleware('permission:pos.shifts');
            Route::delete('/shifts/{shift}', [PosController::class, 'destroyShift'])->middleware('permission:pos.shifts');
            Route::post('/sales', [PosController::class, 'createSale'])->middleware('permission:pos.sell');
        });

        // Orders, Payments, Returns & Delivery Location
        Route::get('/orders', [AdminOrderController::class, 'index'])->middleware('permission:orders.view');
        Route::get('/orders/{order}', [AdminOrderController::class, 'show'])->middleware('permission:orders.view');
        Route::delete('/orders/{order}', [AdminOrderController::class, 'destroy'])->middleware('permission:orders.process');
        Route::post('/orders/{order}/status', [AdminOrderController::class, 'updateStatus'])->middleware('permission:orders.process');
        Route::post('/orders/{order}/waive-delivery-fee', [AdminOrderController::class, 'waiveDeliveryFee'])->middleware('permission:orders.process');
        Route::post('/orders/{order}/location', [AdminOrderController::class, 'recordDeliveryLocation'])->middleware('permission:orders.process');
        Route::delete('/orders/{order}/location', [AdminOrderController::class, 'clearDeliveryLocation'])->middleware('permission:orders.process');
        Route::post('/orders/{order}/returns', [AdminOrderController::class, 'processReturn'])->middleware('permission:orders.returns');
        Route::get('/returns', [AdminOrderController::class, 'returnsIndex'])->middleware('permission:orders.returns');
        Route::post('/payments/{payment}/verify', [AdminOrderController::class, 'verifyPayment'])->middleware('permission:orders.process');

        // Customers & Blocklist
        Route::get('/customers', [CustomerController::class, 'index'])->middleware('permission:customers.view');
        Route::get('/customers/{customer}', [CustomerController::class, 'show'])->middleware('permission:customers.view');
        Route::post('/customers/{customer}/block', [CustomerController::class, 'block'])->middleware('permission:customers.manage');
        Route::post('/customers/{customer}/unblock', [CustomerController::class, 'unblock'])->middleware('permission:customers.manage');
        Route::delete('/customers/{customer}', [CustomerController::class, 'destroy'])->middleware('permission:customers.manage');

        // SMS Notifications
        Route::get('/sms/logs', [SmsLogController::class, 'index'])->middleware('permission:notifications.manage');
        Route::post('/sms/broadcast-new-stock', [SmsLogController::class, 'broadcastNewStock'])->middleware('permission:notifications.manage');
        Route::post('/sms/send-direct', [SmsLogController::class, 'sendDirect'])->middleware('permission:notifications.manage');
        Route::delete('/sms/logs/{smsLog}', [SmsLogController::class, 'destroy'])->middleware('permission:notifications.manage');

        // Settings & Audit Logs
        Route::get('/settings', [SettingsController::class, 'index'])->middleware('permission:settings.manage');
        Route::put('/settings', [SettingsController::class, 'update'])->middleware('permission:settings.manage');
        Route::post('/settings/payment-qr', [SettingsController::class, 'uploadPaymentQr'])->middleware('permission:settings.manage');
        Route::post('/settings/stall-image', [SettingsController::class, 'uploadStallImage'])->middleware('permission:settings.manage');
        Route::get('/audit-logs', [SettingsController::class, 'auditLogs'])->middleware('permission:audit.view');

        // Private AI Business Assistant
        Route::prefix('ai')->middleware('permission:ai.use')->group(function (): void {
            Route::get('/status', [AiController::class, 'status']);
            Route::get('/conversations', [AiController::class, 'conversations']);
            Route::post('/conversations', [AiController::class, 'createConversation']);
            Route::get('/conversations/{conversation}', [AiController::class, 'showConversation']);
            Route::delete('/conversations/{conversation}', [AiController::class, 'deleteConversation']);
            Route::post('/conversations/{conversation}/messages', [AiController::class, 'sendMessage']);
            Route::get('/actions/pending', [AiController::class, 'pendingActions']);
            Route::post('/actions/{action}/approve', [AiController::class, 'approveAction'])->middleware('permission:ai.approve');
            Route::post('/actions/{action}/reject', [AiController::class, 'rejectAction'])->middleware('permission:ai.approve');
        });
    });
});

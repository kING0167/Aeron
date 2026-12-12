<?php

namespace App\Modules\AI\Actions;

use App\Modules\AI\Models\AiAction;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Actions\RecordStockMovementAction;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Notifications\Services\SmsNotificationService;
use App\Modules\Orders\Actions\UpdateOrderStatusAction;
use App\Modules\Orders\Enums\OrderStatus;
use App\Modules\Orders\Models\Order;
use App\Modules\Purchasing\Actions\ReceivePurchaseAction;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Validation\ValidationException;
use Throwable;

class ApproveAiAction
{
    public function __construct(
        private readonly RecordStockMovementAction $recordStockMovement,
        private readonly ReceivePurchaseAction $receivePurchase,
        private readonly UpdateOrderStatusAction $updateOrderStatus,
        private readonly SmsNotificationService $smsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function execute(AiAction $action, ?int $userId = null): AiAction
    {
        if ($action->status !== 'pending') {
            throw ValidationException::withMessages([
                'action' => ["AI action #{$action->id} is already '{$action->status}'."],
            ]);
        }

        $approverId = $userId ?? (int) auth()->id();
        $payload = $action->payload ?? [];

        try {
            $result = match ($action->tool_name) {
                'propose_stock_adjustment' => $this->runStockAdjustment($payload, $approverId),
                'propose_purchase' => $this->runPurchase($payload, $approverId),
                'propose_price_change' => $this->runPriceChange($payload, $approverId),
                'propose_order_status_update' => $this->runOrderStatusUpdate($payload, $approverId),
                'propose_sms_broadcast' => $this->runSmsBroadcast($payload),
                default => throw ValidationException::withMessages(['action' => ["Unsupported tool '{$action->tool_name}'."]]),
            };

            $action->update([
                'status' => 'executed',
                'approved_by' => $approverId,
                'approved_at' => now(),
                'executed_at' => now(),
                'result' => $result,
                'error_message' => null,
            ]);

            $this->auditLogger->log('ai.action.executed', AiAction::class, $action->id, [
                'tool_name' => $action->tool_name,
                'payload' => $payload,
                'result' => $result,
            ], $approverId);

            return $action->fresh();
        } catch (Throwable $e) {
            $action->update([
                'status' => 'failed',
                'approved_by' => $approverId,
                'approved_at' => now(),
                'error_message' => $e->getMessage(),
            ]);

            $this->auditLogger->log('ai.action.failed', AiAction::class, $action->id, [
                'tool_name' => $action->tool_name,
                'error' => $e->getMessage(),
            ], $approverId);

            throw $e;
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function runStockAdjustment(array $payload, int $userId): array
    {
        $movement = $this->recordStockMovement->execute(
            variantId: (int) $payload['variant_id'],
            type: StockMovementType::ADJUSTMENT,
            quantity: (int) $payload['quantity'],
            reason: (string) ($payload['reason'] ?? 'AI-proposed stock adjustment'),
            userId: $userId,
        );

        return ['movement_id' => $movement->id, 'balance_after' => $movement->balance_after];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function runPurchase(array $payload, int $userId): array
    {
        $purchase = $this->receivePurchase->execute(
            supplierId: (int) $payload['supplier_id'],
            items: (array) ($payload['items'] ?? []),
            notes: isset($payload['notes']) ? (string) $payload['notes'] : 'AI-proposed purchase',
            userId: $userId,
        );

        return ['purchase_id' => $purchase->id, 'reference_number' => $purchase->reference_number, 'total_cost' => (float) $purchase->total_cost];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function runPriceChange(array $payload, int $userId): array
    {
        $variant = ProductVariant::query()->findOrFail((int) $payload['variant_id']);
        $oldPrice = (float) $variant->price;
        $newPrice = round((float) $payload['new_price'], 2);

        if ($newPrice < 0) {
            throw ValidationException::withMessages(['new_price' => ['Price cannot be negative.']]);
        }

        $variant->price = $newPrice;
        $variant->save();

        $this->auditLogger->log('catalog.variant.price_changed_via_ai', ProductVariant::class, $variant->id, [
            'old_price' => $oldPrice,
            'new_price' => $newPrice,
            'reason' => $payload['reason'] ?? null,
        ], $userId);

        return ['variant_id' => $variant->id, 'old_price' => $oldPrice, 'new_price' => $newPrice];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function runOrderStatusUpdate(array $payload, int $userId): array
    {
        $order = Order::query()
            ->where('order_number', strtoupper(trim((string) $payload['order_number'])))
            ->firstOrFail();

        $updated = $this->updateOrderStatus->execute(
            order: $order,
            newStatus: OrderStatus::from((string) $payload['new_status']),
            note: isset($payload['note']) ? (string) $payload['note'] : 'Updated via approved AI proposal',
            idVerified: (bool) ($payload['id_verified'] ?? false),
            userId: $userId,
        );

        return ['order_number' => $updated->order_number, 'status' => $updated->status];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function runSmsBroadcast(array $payload): array
    {
        $queued = $this->smsService->broadcastNewStock((string) $payload['message']);

        return ['queued_count' => $queued];
    }
}

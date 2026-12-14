<?php

namespace App\Modules\AI\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\AI\Actions\ApproveAiAction;
use App\Modules\AI\Models\AiAction;
use App\Modules\AI\Models\AiConversation;
use App\Modules\AI\Services\AiChatService;
use App\Modules\AI\Services\GeminiClient;
use App\Modules\AI\Services\OllamaClient;
use App\Modules\Settings\Services\AuditLogger;
use App\Modules\Settings\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class AiController extends Controller
{
    public function status(
        OllamaClient $ollama,
        GeminiClient $gemini,
        AiChatService $chatService,
        SettingsService $settings,
    ): JsonResponse {
        $provider = $chatService->activeProvider();
        $savedModel = trim($settings->getString('ollama_model', ''));

        if ($provider === 'gemini') {
            $defaultGemini = trim((string) config('services.gemini.model', 'gemini-3.5-flash-lite')) ?: 'gemini-3.5-flash-lite';
            $configuredModel = ($savedModel !== '' && str_starts_with($savedModel, 'gemini-'))
                ? $savedModel
                : $defaultGemini;

            return response()->json([
                'provider' => 'gemini',
                'configured_model' => $configuredModel,
                'ollama' => $gemini->status(),
            ]);
        }

        return response()->json([
            'provider' => 'ollama',
            'configured_model' => $savedModel !== '' ? $savedModel : 'llama3.1:8b',
            'ollama' => $ollama->status(),
        ]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $conversations = AiConversation::query()
            ->where('user_id', $request->user()->id)
            ->withCount(['messages', 'actions'])
            ->orderByDesc('updated_at')
            ->limit(30)
            ->get();

        return response()->json(['data' => $conversations]);
    }

    public function createConversation(Request $request, SettingsService $settings): JsonResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:120'],
            'model' => ['nullable', 'string', 'max:80'],
        ]);

        $conversation = AiConversation::query()->create([
            'user_id' => $request->user()->id,
            'title' => $data['title'] ?? 'New Conversation',
            'model' => $data['model'] ?? $settings->getString('ollama_model', 'llama3.1:8b'),
        ]);

        return response()->json(['data' => $conversation], 201);
    }

    public function showConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        abort_unless($conversation->user_id === $request->user()->id, 403);

        $conversation->load(['messages', 'actions']);

        return response()->json(['data' => $conversation]);
    }

    public function deleteConversation(Request $request, AiConversation $conversation, AuditLogger $auditLogger): JsonResponse
    {
        abort_unless($conversation->user_id === $request->user()->id, 403);

        $title = $conversation->title;
        $id = $conversation->id;

        $conversation->messages()->delete();
        $conversation->actions()->delete();
        $conversation->delete();

        $auditLogger->log('ai.conversation.deleted', AiConversation::class, $id, ['title' => $title]);

        return response()->json(['message' => 'Conversation deleted.']);
    }

    public function sendMessage(Request $request, AiConversation $conversation, AiChatService $chatService): JsonResponse
    {
        abort_unless($conversation->user_id === $request->user()->id, 403);

        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
        ]);

        try {
            $result = $chatService->send($conversation, $data['message']);

            return response()->json([
                'data' => $result['message'],
                'created_actions' => $result['created_actions'],
                'conversation' => $conversation->fresh(['messages', 'actions']),
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'message' => 'AI assistant error: '.$e->getMessage(),
            ], 502);
        }
    }

    public function pendingActions(): JsonResponse
    {
        $actions = AiAction::query()
            ->with('conversation:id,title')
            ->where('status', 'pending')
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $actions]);
    }

    public function approveAction(AiAction $action, ApproveAiAction $approveAiAction): JsonResponse
    {
        $executed = $approveAiAction->execute($action);

        return response()->json(['data' => $executed]);
    }

    public function rejectAction(Request $request, AiAction $action, AuditLogger $auditLogger): JsonResponse
    {
        if ($action->status !== 'pending') {
            return response()->json(['message' => "Action is already '{$action->status}'."], 422);
        }

        $action->update([
            'status' => 'rejected',
            'approved_by' => $request->user()->id,
            'approved_at' => now(),
        ]);

        $auditLogger->log('ai.action.rejected', AiAction::class, $action->id, [
            'tool_name' => $action->tool_name,
        ]);

        return response()->json(['data' => $action->fresh()]);
    }
}

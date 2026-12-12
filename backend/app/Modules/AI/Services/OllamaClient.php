<?php

namespace App\Modules\AI\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

class OllamaClient
{
    private function baseUrl(): string
    {
        return rtrim((string) config('services.ollama.url', env('OLLAMA_BASE_URL', 'http://127.0.0.1:11434')), '/');
    }

    /**
     * @return array{online: bool, models: list<string>, error?: string}
     */
    public function status(): array
    {
        try {
            $response = Http::timeout(4)->get($this->baseUrl().'/api/tags');
            if (! $response->successful()) {
                return ['online' => false, 'models' => [], 'error' => 'Ollama returned HTTP '.$response->status()];
            }

            $models = collect($response->json('models', []))
                ->pluck('name')
                ->filter()
                ->values()
                ->all();

            return ['online' => true, 'models' => $models];
        } catch (Throwable $e) {
            return ['online' => false, 'models' => [], 'error' => $e->getMessage()];
        }
    }

    /**
     * @param  list<array<string, mixed>>  $messages
     * @param  list<array<string, mixed>>  $tools
     * @return array<string, mixed>
     */
    public function chat(string $model, array $messages, array $tools = []): array
    {
        $payload = [
            'model' => $model,
            'messages' => $messages,
            'stream' => false,
            'options' => [
                'temperature' => 0.35,
                'num_ctx' => 8192,
            ],
        ];

        if ($tools !== []) {
            $payload['tools'] = $tools;
        }

        $response = Http::timeout(120)->post($this->baseUrl().'/api/chat', $payload);

        if (! $response->successful()) {
            throw new RuntimeException('Ollama request failed (HTTP '.$response->status().'): '.$response->body());
        }

        return $response->json() ?? [];
    }
}

<?php

namespace App\Modules\AI\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

class GeminiClient
{
    public const DEFAULT_MODELS = [
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-flash-latest',
        'gemini-pro-latest',
    ];

    public function isConfigured(): bool
    {
        return $this->apiKey() !== '';
    }

    private function apiKey(): string
    {
        return trim((string) config('services.gemini.api_key', ''));
    }

    private function baseUrl(): string
    {
        return rtrim((string) config('services.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
    }

    /**
     * @return array{online: bool, models: list<string>, error?: string}
     */
    public function status(): array
    {
        if (! $this->isConfigured()) {
            return ['online' => false, 'models' => [], 'error' => 'GEMINI_API_KEY is not configured.'];
        }

        try {
            $response = Http::timeout(6)
                ->withHeaders(['x-goog-api-key' => $this->apiKey()])
                ->get($this->baseUrl().'/models');

            if (! $response->successful()) {
                return ['online' => false, 'models' => [], 'error' => 'Gemini API returned HTTP '.$response->status()];
            }

            $available = collect($response->json('models', []))
                ->map(fn ($m) => str_replace('models/', '', (string) ($m['name'] ?? '')))
                ->filter(fn ($name) => in_array($name, self::DEFAULT_MODELS, true))
                ->values()
                ->all();

            // Preserve preferred ordering
            $ordered = array_values(array_intersect(self::DEFAULT_MODELS, $available));

            return [
                'online' => true,
                'models' => $ordered !== [] ? $ordered : self::DEFAULT_MODELS,
            ];
        } catch (Throwable $e) {
            return ['online' => false, 'models' => [], 'error' => $e->getMessage()];
        }
    }

    /**
     * @param  list<array<string, mixed>>  $messages
     * @param  list<array<string, mixed>>  $tools
     * @return array{message: array{role: string, content: string, tool_calls: list<array<string, mixed>>}}
     */
    public function chat(string $model, array $messages, array $tools = []): array
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('GEMINI_API_KEY is not configured.');
        }

        $systemParts = [];
        $contents = [];

        foreach ($messages as $msg) {
            $role = (string) ($msg['role'] ?? 'user');
            $content = (string) ($msg['content'] ?? '');

            if ($role === 'system') {
                if ($content !== '') {
                    $systemParts[] = $content;
                }

                continue;
            }

            if ($role === 'tool') {
                $fnName = (string) ($msg['tool_name'] ?? 'tool');
                $decoded = json_decode($content, true);
                $responseObj = is_array($decoded) ? $decoded : ['result' => $content];
                $contents[] = [
                    'role' => 'user',
                    'parts' => [[
                        'functionResponse' => [
                            'name' => $fnName,
                            'response' => $responseObj,
                        ],
                    ]],
                ];

                continue;
            }

            if ($role === 'assistant') {
                $parts = [];
                if ($content !== '') {
                    $parts[] = ['text' => $content];
                }
                foreach (($msg['tool_calls'] ?? []) as $tc) {
                    $fnName = (string) ($tc['function']['name'] ?? '');
                    $rawArgs = $tc['function']['arguments'] ?? [];
                    $args = is_string($rawArgs) ? (json_decode($rawArgs, true) ?? []) : (array) $rawArgs;
                    if ($fnName !== '') {
                        $partObj = [
                            'functionCall' => [
                                'name' => $fnName,
                                'args' => (object) $args,
                            ],
                        ];
                        if (! empty($tc['thought_signature']) && is_string($tc['thought_signature'])) {
                            $partObj['thoughtSignature'] = $tc['thought_signature'];
                        }
                        $parts[] = $partObj;
                    }
                }
                if ($parts !== []) {
                    $contents[] = ['role' => 'model', 'parts' => $parts];
                }

                continue;
            }

            if ($content !== '') {
                $contents[] = [
                    'role' => 'user',
                    'parts' => [['text' => $content]],
                ];
            }
        }

        $payload = [
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.35,
            ],
        ];

        if ($systemParts !== []) {
            $payload['systemInstruction'] = [
                'parts' => [['text' => implode("\n\n", $systemParts)]],
            ];
        }

        if ($tools !== []) {
            $declarations = [];
            foreach ($tools as $tool) {
                $fn = $tool['function'] ?? null;
                if (! is_array($fn) || empty($fn['name'])) {
                    continue;
                }
                $decl = [
                    'name' => (string) $fn['name'],
                    'description' => (string) ($fn['description'] ?? ''),
                ];
                if (! empty($fn['parameters'])) {
                    $decl['parameters'] = $this->convertSchema((array) $fn['parameters']);
                }
                $declarations[] = $decl;
            }

            if ($declarations !== []) {
                $payload['tools'] = [['functionDeclarations' => $declarations]];
            }
        }

        $cleanModel = str_replace('models/', '', trim($model)) ?: 'gemini-3.5-flash-lite';
        $url = "{$this->baseUrl()}/models/{$cleanModel}:generateContent";

        $response = Http::timeout(60)
            ->withHeaders(['x-goog-api-key' => $this->apiKey()])
            ->post($url, $payload);

        if (! $response->successful()) {
            $errMsg = $response->json('error.message') ?? $response->body();
            throw new RuntimeException('Gemini request failed (HTTP '.$response->status().'): '.$errMsg);
        }

        $parts = $response->json('candidates.0.content.parts', []);
        $textChunks = [];
        $toolCalls = [];

        foreach ($parts as $part) {
            if (isset($part['text']) && is_string($part['text'])) {
                $textChunks[] = $part['text'];
            }
            if (isset($part['functionCall']) && is_array($part['functionCall'])) {
                $callEntry = [
                    'function' => [
                        'name' => (string) ($part['functionCall']['name'] ?? ''),
                        'arguments' => (array) ($part['functionCall']['args'] ?? []),
                    ],
                ];
                if (isset($part['thoughtSignature']) && is_string($part['thoughtSignature'])) {
                    $callEntry['thought_signature'] = $part['thoughtSignature'];
                }
                $toolCalls[] = $callEntry;
            }
        }

        return [
            'message' => [
                'role' => 'assistant',
                'content' => trim(implode("\n", $textChunks)),
                'tool_calls' => $toolCalls,
            ],
        ];
    }

    /**
     * Recursively convert OpenAI/Ollama JSON schema types to Gemini Schema format.
     *
     * @param  array<string, mixed>  $schema
     * @return array<string, mixed>
     */
    private function convertSchema(array $schema): array
    {
        $out = [];

        if (isset($schema['type'])) {
            $out['type'] = strtoupper((string) $schema['type']);
        }
        if (isset($schema['description'])) {
            $out['description'] = (string) $schema['description'];
        }
        if (isset($schema['enum']) && is_array($schema['enum'])) {
            $out['enum'] = array_values($schema['enum']);
        }
        if (isset($schema['properties'])) {
            $props = [];
            foreach ((array) $schema['properties'] as $propName => $propSchema) {
                $props[$propName] = $this->convertSchema((array) $propSchema);
            }
            $out['properties'] = (object) $props;
        }
        if (isset($schema['items']) && is_array($schema['items'])) {
            $out['items'] = $this->convertSchema($schema['items']);
        }
        if (isset($schema['required']) && is_array($schema['required']) && $schema['required'] !== []) {
            $out['required'] = array_values($schema['required']);
        }

        return $out;
    }
}

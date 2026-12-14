<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class PublicUploadStorage
{
    public static function usesSupabase(): bool
    {
        return self::supabaseUrl() !== '' && self::supabaseServiceKey() !== '';
    }

    /**
     * Store an uploaded file on Supabase Storage (when configured in production)
     * or on Laravel's local `public` disk (for local dev & automated tests).
     *
     * Returns either a full public HTTPS URL (Supabase) or a relative `public`-disk path.
     */
    public static function store(UploadedFile $file, string $folder): string
    {
        if (! self::usesSupabase()) {
            return $file->store($folder, 'public');
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
        $objectPath = trim($folder, '/').'/'.Str::random(32).'.'.$ext;
        $bucket = self::supabaseBucket();
        $endpoint = self::supabaseUrl()."/storage/v1/object/{$bucket}/{$objectPath}";

        $binary = file_get_contents($file->getRealPath());
        if ($binary === false) {
            throw new RuntimeException('Unable to read uploaded file.');
        }

        $response = Http::timeout(30)
            ->withHeaders(array_merge(self::supabaseHeaders(), [
                'x-upsert' => 'true',
            ]))
            ->withBody($binary, $file->getMimeType() ?: 'application/octet-stream')
            ->post($endpoint);

        if (! $response->successful()) {
            throw new RuntimeException('Cloud storage upload failed (HTTP '.$response->status().'): '.$response->body());
        }

        return self::supabaseUrl()."/storage/v1/object/public/{$bucket}/{$objectPath}";
    }

    public static function url(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        $appUrl = rtrim((string) config('app.url', ''), '/');
        if (str_starts_with($path, '/')) {
            if (app()->environment('production') && str_starts_with($path, '/storage/') && str_starts_with($appUrl, 'https://')) {
                return $appUrl.$path;
            }

            return $path;
        }

        if (app()->environment('production') && str_starts_with($appUrl, 'https://')) {
            return Storage::disk('public')->url($path);
        }

        return Storage::url($path);
    }

    /**
     * Delete a previously uploaded file from Supabase Storage (if it belongs to our bucket)
     * or from Laravel's local `public` disk (including Railway persistent volume).
     * Failures are logged and never block DB deletes.
     */
    public static function delete(?string $path): void
    {
        if (! $path) {
            return;
        }

        $trimmed = trim($path);
        if ($trimmed === '') {
            return;
        }

        // Handle full APP_URL/storage/... URLs (e.g., Railway persistent volume)
        $appStoragePrefix = rtrim((string) config('app.url', ''), '/').'/storage/';
        if ($appStoragePrefix !== '/storage/' && str_starts_with($trimmed, $appStoragePrefix)) {
            $relative = ltrim(substr($trimmed, strlen($appStoragePrefix)), '/');
            if ($relative !== '') {
                Storage::disk('public')->delete($relative);
            }

            return;
        }

        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://')) {
            if (! self::usesSupabase()) {
                return;
            }

            $bucket = self::supabaseBucket();
            $prefix = self::supabaseUrl()."/storage/v1/object/public/{$bucket}/";
            if (! str_starts_with($trimmed, $prefix)) {
                return;
            }

            $objectPath = ltrim(rawurldecode(substr($trimmed, strlen($prefix))), '/');
            if ($objectPath === '') {
                return;
            }

            try {
                $response = Http::timeout(15)
                    ->withHeaders(self::supabaseHeaders())
                    ->delete(self::supabaseUrl()."/storage/v1/object/{$bucket}", [
                        'prefixes' => [$objectPath],
                    ]);

                if (! $response->successful()) {
                    Log::warning('Supabase storage delete failed', [
                        'object_path' => $objectPath,
                        'status' => $response->status(),
                        'body' => $response->body(),
                    ]);
                }
            } catch (\Throwable $e) {
                Log::warning('Supabase storage delete exception', [
                    'object_path' => $objectPath,
                    'error' => $e->getMessage(),
                ]);
            }

            return;
        }

        if (str_starts_with($trimmed, '/storage/')) {
            $relative = ltrim(substr($trimmed, strlen('/storage/')), '/');
            if ($relative !== '') {
                Storage::disk('public')->delete($relative);
            }

            return;
        }

        if (str_starts_with($trimmed, '/')) {
            return;
        }

        Storage::disk('public')->delete($trimmed);
    }

    private static function supabaseHeaders(): array
    {
        $key = self::supabaseServiceKey();
        $headers = ['apikey' => $key];

        // Modern Supabase keys ("sb_secret_...") are NOT JWTs and must only be sent in `apikey`.
        // Legacy JWT `service_role` keys also need `Authorization: Bearer`.
        if (! str_starts_with($key, 'sb_secret_') && ! str_starts_with($key, 'sb_publishable_')) {
            $headers['Authorization'] = 'Bearer '.$key;
        }

        return $headers;
    }

    private static function supabaseUrl(): string
    {
        $url = rtrim((string) config('services.supabase.url', ''), '/');

        return preg_replace('#/rest/v1$#i', '', $url) ?? $url;
    }

    private static function supabaseServiceKey(): string
    {
        return trim((string) config('services.supabase.service_key', ''));
    }

    private static function supabaseBucket(): string
    {
        return trim((string) config('services.supabase.storage_bucket', 'aeron-uploads')) ?: 'aeron-uploads';
    }
}

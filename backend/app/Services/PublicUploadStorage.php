<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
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
            ->withHeaders([
                'Authorization' => 'Bearer '.self::supabaseServiceKey(),
                'apikey' => self::supabaseServiceKey(),
                'x-upsert' => 'true',
            ])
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

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        return Storage::url($path);
    }

    private static function supabaseUrl(): string
    {
        return rtrim((string) config('services.supabase.url', ''), '/');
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

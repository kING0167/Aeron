<?php

$extraOrigins = array_values(array_filter(array_map(
    static fn (string $v) => rtrim(trim($v), '/'),
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', '')),
)));

$allowedOrigins = array_values(array_unique(array_filter(array_merge([
    rtrim((string) env('FRONTEND_ADMIN_URL', 'http://localhost:4201'), '/'),
    rtrim((string) env('FRONTEND_STOREFRONT_URL', 'http://localhost:4200'), '/'),
    'http://127.0.0.1:4200',
    'http://127.0.0.1:4201',
], $extraOrigins))));

$patterns = env('APP_ENV') === 'local'
    ? ['#^http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):(4200|4201)$#']
    : ['#^https://[a-z0-9-]+(\.[a-z0-9-]+)?\.pages\.dev$#'];

return [

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => $patterns,

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => true,

];

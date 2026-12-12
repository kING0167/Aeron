<?php

return [

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_filter([
        env('FRONTEND_ADMIN_URL', 'http://localhost:4201'),
        env('FRONTEND_STOREFRONT_URL', 'http://localhost:4200'),
        'http://127.0.0.1:4200',
        'http://127.0.0.1:4201',
    ]),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => true,

];

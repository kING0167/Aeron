#!/bin/sh
set -e

export PORT="${PORT:-10000}"

# Normalize APP_KEY so Render auto-generated secrets always match Laravel's 32-byte AES-256-CBC requirement
if [ -n "$APP_KEY" ]; then
  APP_KEY="$(php -r '
    $k = getenv("APP_KEY");
    if (str_starts_with($k, "base64:") && strlen(base64_decode(substr($k, 7), true) ?: "") === 32) {
      echo $k;
    } elseif (strlen($k) === 32) {
      echo $k;
    } else {
      echo "base64:" . base64_encode(hash("sha256", $k, true));
    }
  ')"
  export APP_KEY
fi

# Render Nginx config with dynamic PORT
envsubst '${PORT}' < /etc/nginx/templates/default.conf.template > /etc/nginx/http.d/default.conf

# Ensure public storage symlink exists
php artisan storage:link --force >/dev/null 2>&1 || true

# Run pending database migrations & idempotent base seeders safely on boot
php artisan migrate --force
php artisan db:seed --force

# Warm Laravel config/route caches for fast cold starts
php artisan config:cache
php artisan route:cache

# Ensure PHP-FPM workers (www-data) can write logs/cache
chown -R www-data:www-data storage bootstrap/cache

# Start PHP-FPM in background and Nginx in foreground
php-fpm -D
exec nginx -g 'daemon off;'

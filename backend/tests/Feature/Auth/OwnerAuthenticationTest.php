<?php

use App\Models\User;
use App\Modules\Auth\Enums\PermissionName;
use App\Modules\Auth\Enums\RoleName;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Support\Facades\Hash;

it('returns healthy status from api health endpoint', function (): void {
    $response = $this->getJson('/api/v1/health');

    $response->assertOk()
        ->assertJsonStructure(['status', 'service', 'database', 'timestamp'])
        ->assertJson([
            'status' => 'ok',
            'database' => 'pgsql',
        ]);
});

it('allows both configured admins to log in, removes legacy seed account, supports remember-me expiry, and logs out', function (): void {
    $this->seed(DatabaseSeeder::class);

    $this->assertDatabaseCount('users', 2);
    $this->assertDatabaseMissing('users', ['email' => 'owner@vapesystem.local']);

    $loginResponse = $this->postJson('/api/v1/auth/login', [
        'email' => 'bulongkingsly@gmail.com',
        'password' => 'Kingslybulong_l07',
        'device_name' => 'Chrome on Windows',
        'remember' => true,
    ]);

    $loginResponse->assertOk()
        ->assertJsonStructure([
            'token',
            'token_type',
            'remember',
            'expires_at',
            'user' => ['id', 'name', 'email', 'roles', 'permissions'],
        ])
        ->assertJsonPath('token_type', 'Bearer')
        ->assertJsonPath('remember', true)
        ->assertJsonPath('user.email', 'bulongkingsly@gmail.com')
        ->assertJsonPath('user.roles.0', RoleName::OWNER->value);

    $token = $loginResponse->json('token');
    expect($token)->toBeString()->not->toBeEmpty();
    expect($loginResponse->json('user.permissions'))->toContain(PermissionName::CATALOG_MANAGE->value);

    // Remembered token lasts ~30 days
    $rememberExpires = \Illuminate\Support\Carbon::parse($loginResponse->json('expires_at'));
    expect(now()->diffInDays($rememberExpires, false))->toBeGreaterThanOrEqual(29);

    $this->withToken($token)
        ->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('user.email', 'bulongkingsly@gmail.com');

    $this->withToken($token)
        ->getJson('/api/v1/admin/ping')
        ->assertOk()
        ->assertJsonPath('status', 'authorized');

    $this->withToken($token)
        ->postJson('/api/v1/auth/logout')
        ->assertOk()
        ->assertJsonPath('message', 'Logged out successfully.');

    $this->assertDatabaseCount('personal_access_tokens', 0);

    // Second admin account signs in without remember-me (~12 hours)
    $secondLogin = $this->postJson('/api/v1/auth/login', [
        'email' => 'dianeguiam@icloud.com',
        'password' => '12345678',
        'remember' => false,
    ])->assertOk()
        ->assertJsonPath('remember', false)
        ->assertJsonPath('user.email', 'dianeguiam@icloud.com');

    $shortExpires = \Illuminate\Support\Carbon::parse($secondLogin->json('expires_at'));
    expect(now()->diffInHours($shortExpires, false))->toBeLessThanOrEqual(12);
});

it('rejects invalid credentials with validation error', function (): void {
    $this->seed(DatabaseSeeder::class);

    $this->postJson('/api/v1/auth/login', [
        'email' => 'bulongkingsly@gmail.com',
        'password' => 'wrong-password',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

it('blocks unauthenticated access to protected endpoints', function (): void {
    $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    $this->getJson('/api/v1/admin/ping')->assertUnauthorized();
});

it('blocks authenticated users without an admin role from admin endpoints', function (): void {
    $this->seed(RoleAndPermissionSeeder::class);

    $regularUser = User::factory()->create([
        'password' => Hash::make('Secret123!'),
    ]);

    $token = $regularUser->createToken('test')->plainTextToken;

    $this->withToken($token)
        ->getJson('/api/v1/admin/ping')
        ->assertForbidden();
});

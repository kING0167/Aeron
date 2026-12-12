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

it('allows the seeded owner to log in, fetch profile, access admin route, and log out', function (): void {
    $this->seed(DatabaseSeeder::class);

    $loginResponse = $this->postJson('/api/v1/auth/login', [
        'email' => 'owner@vapesystem.local',
        'password' => 'ChangeMe123!',
        'device_name' => 'pest-test',
    ]);

    $loginResponse->assertOk()
        ->assertJsonStructure([
            'token',
            'token_type',
            'user' => ['id', 'name', 'email', 'roles', 'permissions'],
        ])
        ->assertJsonPath('token_type', 'Bearer')
        ->assertJsonPath('user.email', 'owner@vapesystem.local')
        ->assertJsonPath('user.roles.0', RoleName::OWNER->value);

    $token = $loginResponse->json('token');
    expect($token)->toBeString()->not->toBeEmpty();
    expect($loginResponse->json('user.permissions'))->toContain(PermissionName::CATALOG_MANAGE->value);

    $this->withToken($token)
        ->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('user.email', 'owner@vapesystem.local');

    $this->withToken($token)
        ->getJson('/api/v1/admin/ping')
        ->assertOk()
        ->assertJsonPath('status', 'authorized');

    $this->withToken($token)
        ->postJson('/api/v1/auth/logout')
        ->assertOk()
        ->assertJsonPath('message', 'Logged out successfully.');

    $this->assertDatabaseCount('personal_access_tokens', 0);
});

it('rejects invalid credentials with validation error', function (): void {
    $this->seed(DatabaseSeeder::class);

    $this->postJson('/api/v1/auth/login', [
        'email' => 'owner@vapesystem.local',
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

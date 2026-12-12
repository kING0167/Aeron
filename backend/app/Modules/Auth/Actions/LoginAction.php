<?php

namespace App\Modules\Auth\Actions;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class LoginAction
{
    /**
     * @return array{user: User, token: string, expires_at: string}
     */
    public function execute(
        string $email,
        string $password,
        string $deviceName = 'admin-web',
        bool $remember = false,
    ): array {
        $user = User::query()->where('email', mb_strtolower(trim($email)))->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $expiresAt = $remember ? now()->addDays(30) : now()->addHours(12);
        $token = $user->createToken($deviceName, ['*'], $expiresAt)->plainTextToken;

        $user->load('roles', 'permissions');

        return [
            'user' => $user,
            'token' => $token,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }
}

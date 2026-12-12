<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Auth\Enums\RoleName;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class OwnerUserSeeder extends Seeder
{
    public function run(): void
    {
        $email = env('OWNER_EMAIL', 'owner@vapesystem.local');
        $password = env('OWNER_PASSWORD', 'ChangeMe123!');
        $name = env('OWNER_NAME', 'Store Owner');

        $owner = User::query()->firstOrCreate(
            ['email' => mb_strtolower(trim($email))],
            [
                'name' => $name,
                'password' => Hash::make($password),
                'email_verified_at' => now(),
            ],
        );

        if (! $owner->hasRole(RoleName::OWNER->value)) {
            $owner->assignRole(RoleName::OWNER->value);
        }
    }
}

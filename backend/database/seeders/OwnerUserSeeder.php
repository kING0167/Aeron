<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Auth\Enums\RoleName;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class OwnerUserSeeder extends Seeder
{
    public function run(): void
    {
        $admins = [
            [
                'email' => 'bulongkingsly@gmail.com',
                'name' => 'Kingsly Bulong',
                'password' => 'Kingslybulong_l07',
            ],
            [
                'email' => 'dianeguiam@icloud.com',
                'name' => 'Diane Guiam',
                'password' => '12345678',
            ],
        ];

        $primaryOwner = null;
        $allowedEmails = [];

        foreach ($admins as $account) {
            $email = mb_strtolower(trim($account['email']));
            $allowedEmails[] = $email;

            $user = User::query()->updateOrCreate(
                ['email' => $email],
                [
                    'name' => $account['name'],
                    'password' => Hash::make($account['password']),
                    'email_verified_at' => now(),
                ],
            );

            if (! $user->hasRole(RoleName::OWNER->value)) {
                $user->assignRole(RoleName::OWNER->value);
            }

            if ($primaryOwner === null) {
                $primaryOwner = $user;
            }
        }

        // Remove the old seed account (owner@vapesystem.local) safely if present
        $legacyUsers = User::query()->whereNotIn('email', $allowedEmails)->get();

        foreach ($legacyUsers as $legacy) {
            DB::transaction(function () use ($legacy, $primaryOwner): void {
                if ($primaryOwner) {
                    DB::table('pos_shifts')->where('user_id', $legacy->id)->update(['user_id' => $primaryOwner->id]);
                    DB::table('ai_conversations')->where('user_id', $legacy->id)->update(['user_id' => $primaryOwner->id]);
                    DB::table('stock_movements')->where('user_id', $legacy->id)->update(['user_id' => $primaryOwner->id]);
                    DB::table('stocktakes')->where('user_id', $legacy->id)->update(['user_id' => $primaryOwner->id]);
                    DB::table('purchases')->where('received_by', $legacy->id)->update(['received_by' => $primaryOwner->id]);
                    DB::table('orders')->where('created_by', $legacy->id)->update(['created_by' => $primaryOwner->id]);
                    DB::table('payments')->where('verified_by', $legacy->id)->update(['verified_by' => $primaryOwner->id]);
                    DB::table('order_status_history')->where('changed_by', $legacy->id)->update(['changed_by' => $primaryOwner->id]);
                    DB::table('returns')->where('processed_by', $legacy->id)->update(['processed_by' => $primaryOwner->id]);
                    DB::table('ai_actions')->where('approved_by', $legacy->id)->update(['approved_by' => $primaryOwner->id]);
                    DB::table('audit_logs')->where('user_id', $legacy->id)->update(['user_id' => $primaryOwner->id]);
                }

                $legacy->tokens()->delete();
                $legacy->delete();
            });
        }
    }
}

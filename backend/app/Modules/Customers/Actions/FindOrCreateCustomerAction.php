<?php

namespace App\Modules\Customers\Actions;

use App\Modules\Customers\Models\Customer;

class FindOrCreateCustomerAction
{
    public function execute(string $phone, string $name, ?bool $smsOptIn = null): Customer
    {
        $normalized = Customer::normalizePhone($phone);

        $customer = Customer::query()->where('phone', $normalized)->first();

        if (! $customer) {
            return Customer::query()->create([
                'name' => trim($name),
                'phone' => $normalized,
                'sms_opt_in' => (bool) $smsOptIn,
                'sms_consent_at' => $smsOptIn ? now() : null,
            ]);
        }

        $updates = [];
        if (trim($name) !== '' && $customer->name !== trim($name)) {
            $updates['name'] = trim($name);
        }
        if ($smsOptIn !== null && $customer->sms_opt_in !== $smsOptIn) {
            $updates['sms_opt_in'] = $smsOptIn;
            $updates['sms_consent_at'] = $smsOptIn ? now() : null;
        }

        if ($updates !== []) {
            $customer->update($updates);
        }

        return $customer;
    }
}

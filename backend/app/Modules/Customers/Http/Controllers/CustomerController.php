<?php

namespace App\Modules\Customers\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Orders\Models\Order;
use App\Modules\Settings\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $customers = Customer::query()
            ->withCount('orders')
            ->withSum(['orders as total_spent' => fn ($q) => $q->whereIn('status', ['delivered', 'completed'])], 'total')
            ->when($request->filled('search'), function ($q) use ($request): void {
                $term = '%'.strtolower(trim($request->string('search')->toString())).'%';
                $q->whereRaw('LOWER(name) LIKE ? OR phone LIKE ?', [$term, $term]);
            })
            ->when($request->has('is_blocked'), fn ($q) => $q->where('is_blocked', $request->boolean('is_blocked')))
            ->orderByDesc('updated_at')
            ->paginate($request->integer('per_page', 25));

        return response()->json($customers);
    }

    public function show(Customer $customer): JsonResponse
    {
        $customer->load([
            'orders' => fn ($q) => $q->with('items', 'payments')->orderByDesc('id')->limit(50),
        ]);

        return response()->json(['data' => $customer]);
    }

    public function block(Request $request, Customer $customer, AuditLogger $auditLogger): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $customer->update([
            'is_blocked' => true,
            'block_reason' => $data['reason'],
            'blocked_at' => now(),
        ]);

        $auditLogger->log('customers.blocked', Customer::class, $customer->id, [
            'phone' => $customer->phone,
            'reason' => $data['reason'],
        ]);

        return response()->json(['data' => $customer]);
    }

    public function unblock(Customer $customer, AuditLogger $auditLogger): JsonResponse
    {
        $customer->update([
            'is_blocked' => false,
            'block_reason' => null,
            'blocked_at' => null,
        ]);

        $auditLogger->log('customers.unblocked', Customer::class, $customer->id, [
            'phone' => $customer->phone,
        ]);

        return response()->json(['data' => $customer]);
    }

    public function destroy(Customer $customer, AuditLogger $auditLogger): JsonResponse
    {
        $info = [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
        ];

        DB::transaction(function () use ($customer, $auditLogger, $info): void {
            // Preserve historical order records while unlinking the deleted customer profile
            Order::query()->where('customer_id', $customer->id)->update(['customer_id' => null]);

            $auditLogger->log('customers.deleted', Customer::class, $customer->id, $info);

            $customer->delete();
        });

        return response()->json(['message' => "Customer \"{$info['name']}\" deleted."]);
    }

    public function optOutByPhone(Request $request): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:32'],
        ]);

        $normalized = Customer::normalizePhone($data['phone']);
        Customer::query()->where('phone', $normalized)->update([
            'sms_opt_in' => false,
        ]);

        return response()->json(['message' => 'Phone number unsubscribed from marketing SMS.']);
    }
}

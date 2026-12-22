<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\Employee;
use App\Models\FirmProfile;
use App\Models\ProfileChange;
use App\Models\Supplier;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/**
 * A profile's Change History (Part II 8): every field changed, from what,
 * to what, by whom and when, newest first. Whoever can open the profile
 * can read its history.
 *
 *   GET /employees/{id}/history
 *   GET /clients/{id}/history
 *   GET /suppliers/{id}/history
 *   GET /firm/history
 *   GET /invoices/{id}/history     an invoice's audit history (Part IV 13.6)
 */
class ProfileHistoryController extends Controller
{
    public function employee(Employee $employee): JsonResponse
    {
        Gate::authorize('view-employee', $employee);

        return $this->history($employee);
    }

    public function client(Client $client): JsonResponse
    {
        return $this->history($client);
    }

    public function supplier(Supplier $supplier): JsonResponse
    {
        return $this->history($supplier);
    }

    public function invoice(ClientInvoice $invoice): JsonResponse
    {
        return $this->history($invoice);
    }

    public function firm(): JsonResponse
    {
        return $this->history(FirmProfile::current());
    }

    private function history(Model $profile): JsonResponse
    {
        $rows = $profile->profileChanges()->limit(500)->get()->map(fn (ProfileChange $change) => $change->toRow());

        return response()->json(['data' => $rows->values()]);
    }
}

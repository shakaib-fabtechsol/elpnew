<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\FirmBankAccount;
use App\Services\Banking\BookEntries;
use App\Support\Keys;
use Illuminate\Http\JsonResponse;

/**
 * The firm's bank accounts as Banking reads them: each with its book balance
 * (opening balance and every SADEED record since) and whether it holds the
 * firm's own money or clients'; and one account's history.
 */
class BankAccountBookController extends Controller
{
    use BankingAccess;

    public function index(BookEntries $book): JsonResponse
    {
        $this->mayView();

        return response()->json(['data' => $book->accounts()->map(fn ($a) => self::shape($a, $book))->values()]);
    }

    public function entries(FirmBankAccount $account, BookEntries $book): JsonResponse
    {
        $this->mayView();
        $running = (float) $account->opening_balance;
        $rows = $book->forAccount($account->id)->map(function ($e) use (&$running) {
            $running = round($running + $e['amount'], 3);

            return [...$e, 'balance' => $running];
        })->reverse()->values();

        return response()->json(['data' => $rows, 'account' => self::shape($account, $book)]);
    }

    public static function shape(FirmBankAccount $account, BookEntries $book): array
    {
        return [
            ...Keys::camel(collect($account->attributesToArray())->except(['created_at', 'updated_at'])->all()),
            'bookBalance' => $book->balance($account),
            'fundType' => BookEntries::holdsClientFunds($account) ? 'client' : 'firm',
        ];
    }
}

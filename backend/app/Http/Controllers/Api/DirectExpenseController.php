<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DirectExpense;
use App\Models\FirmBranch;
use App\Models\User;
use App\Services\Permissions\Access;
use App\Support\Numbering;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Direct expenses - Add Expense and Expense Reports (System Permissions >
 * Finance > Expenses).
 *
 *   GET    /direct-expenses                ?typeKey= ?branch= ?from= ?to= ?search=
 *   GET    /direct-expenses/{id}
 *   POST   /direct-expenses                expenses.create - with the receipt
 *   DELETE /direct-expenses/{id}           expenses.delete
 *   GET    /direct-expenses/{id}/receipt
 *
 * Money already spent: recorded as it is, with no approval route. Numbered
 * EXP-<year>-00001 on the year of the expense, from a sequence that never
 * hands a number out twice - not even one freed by a deletion.
 */
class DirectExpenseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->allow($request->user(), 'expenses.view');

        $query = DirectExpense::query()->visibleTo($request->user())->orderByDesc('spent_on')->orderByDesc('id');
        if ($type = $request->string('typeKey')->toString()) {
            $query->where('type_key', $type);
        }
        if ($branch = $request->string('branch')->toString()) {
            $query->where('branch', $branch);
        }
        if ($from = $request->date('from')) {
            $query->whereDate('spent_on', '>=', $from);
        }
        if ($to = $request->date('to')) {
            $query->whereDate('spent_on', '<=', $to);
        }
        if ($term = trim($request->string('search')->toString())) {
            $query->where(fn ($q) => $q->where('expense_no', 'like', "%$term%")
                ->orWhere('description', 'like', "%$term%")
                ->orWhere('created_by_name', 'like', "%$term%"));
        }

        return response()->json(['data' => $query->get()->map(fn (DirectExpense $one) => self::shape($one))->all()]);
    }

    public function show(Request $request, DirectExpense $directExpense): JsonResponse
    {
        $this->allow($request->user(), 'expenses.view');
        $this->mayRead($request->user(), $directExpense);

        return response()->json(['data' => self::shape($directExpense)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->allow($user, 'expenses.create');

        $data = $request->validate([
            'typeKey' => ['required', Rule::in(PaymentRequestController::TYPE_KEYS)],
            'path' => ['required', 'array', 'min:1', 'max:4'],
            'path.*' => ['required', 'string', 'max:120'],
            'linkKind' => ['nullable', Rule::in(DirectExpense::LINK_KINDS), 'required_with:linkId'],
            'linkId' => ['nullable', 'integer', 'min:1', 'required_with:linkKind'],
            // The branch it was spent for (D-3); asked for once the firm has branches.
            'branch' => [Rule::requiredIf(fn () => FirmBranch::exists()), 'nullable', 'string', 'max:60', Rule::exists('firm_branches', 'name')],
            'date' => ['required', 'date', 'before_or_equal:'.now()->addYear()->toDateString()],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999'],
            'description' => [Rule::requiredIf($request->input('typeKey') === 'other'), 'nullable', 'string', 'max:2000'],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'description.required' => 'A description is required for this expense type.',
            'path.required' => 'Classify the expense before saving.',
            'branch.required' => 'Choose the branch this expense was for.',
        ]);

        $spentOn = CarbonImmutable::parse($data['date']);
        $file = $request->file('receipt');
        $expense = DirectExpense::create([
            'expense_no' => Numbering::yearly('EXP', 5, (int) $spentOn->format('Y')),
            'type_key' => $data['typeKey'],
            'path' => array_values($data['path']),
            'link_kind' => $data['linkKind'] ?? null,
            'link_id' => $data['linkId'] ?? null,
            'branch' => $data['branch'] ?? null,
            'spent_on' => $spentOn->toDateString(),
            'amount' => $data['amount'],
            'description' => isset($data['description']) ? trim($data['description']) : null,
            'receipt_path' => $file?->store('direct-expenses/receipts', 'local'),
            'receipt_name' => $file?->getClientOriginalName(),
            'created_by' => $user->id,
            'created_by_name' => $user->name,
        ]);

        return response()->json(['data' => self::shape($expense)], 201);
    }

    public function destroy(Request $request, DirectExpense $directExpense): JsonResponse
    {
        $this->allow($request->user(), 'expenses.delete');
        $this->mayRead($request->user(), $directExpense);

        if ($directExpense->receipt_path) {
            Storage::disk('local')->delete($directExpense->receipt_path);
        }
        $directExpense->delete();

        return response()->json(['data' => ['id' => $directExpense->id]]);
    }

    public function receipt(Request $request, DirectExpense $directExpense): StreamedResponse
    {
        $this->allow($request->user(), 'expenses.view');
        $this->mayRead($request->user(), $directExpense);
        abort_unless($directExpense->receipt_path && Storage::disk('local')->exists($directExpense->receipt_path), 404);

        return Storage::disk('local')->download($directExpense->receipt_path, $directExpense->receipt_name);
    }

    private function allow(User $user, string ...$keys): void
    {
        abort_unless(Access::allows($user, ...$keys), 403, 'You do not have permission to do this.');
    }

    private function mayRead(User $user, DirectExpense $directExpense): void
    {
        abort_unless(DirectExpense::query()->visibleTo($user)->whereKey($directExpense->id)->exists(), 404);
    }

    private static function stamp(?CarbonInterface $at): string
    {
        return $at ? $at->copy()->timezone(config('app.timezone'))->format('Y-m-d H:i') : '';
    }

    /** A direct expense as the screens read it (the browser's expense record). */
    public static function shape(DirectExpense $expense): array
    {
        return [
            'id' => $expense->id,
            'expenseNo' => $expense->expense_no,
            'typeKey' => $expense->type_key,
            'path' => $expense->path ?? [],
            'linkKind' => $expense->link_kind,
            'linkId' => $expense->link_id,
            'branch' => $expense->branch ?? '',
            'date' => $expense->spent_on?->format('Y-m-d') ?? '',
            'amount' => $expense->amount,
            'description' => $expense->description ?? '',
            'receipt' => $expense->receipt_name ?? '',
            'receiptPath' => $expense->receipt_path ? 'direct-expenses/'.$expense->id.'/receipt' : null,
            'createdById' => $expense->created_by,
            'createdBy' => $expense->created_by_name ?? '',
            'createdAt' => self::stamp($expense->created_at),
        ];
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FirmBranch;
use App\Support\Numbering;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * The SADEED Numbering System's settings (Part II 17), under Firm Profile ->
 * Branches:
 *
 *   GET  /numbering   each series - its format, last and next number - and
 *                     each branch's case file code and next case file number
 *   PUT  /numbering   a series' or a branch's starting number, a branch's code
 *
 * Numbers are only ever handed out by the server. A starting number can be
 * moved on, never back - a number once given is never given again - and a
 * branch's code is fixed once a case file has been numbered with it.
 */
class NumberingController extends Controller
{
    /** The firm-wide series: Employees, Clients, Business Partners. */
    public const SERIES = ['EMP' => 'Employees', 'CL' => 'Clients', 'BP' => 'Business Partners'];

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->state()]);
    }

    public function update(Request $request): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'series' => ['sometimes', 'array'],
            'series.*.key' => ['required', 'in:'.implode(',', array_keys(self::SERIES))],
            'series.*.start' => ['required', 'integer', 'min:1', 'max:99999999'],
            'branches' => ['sometimes', 'array'],
            'branches.*.id' => ['required', 'integer', 'exists:firm_branches,id'],
            'branches.*.caseCode' => ['required', 'string', 'regex:/^[1-9][0-9]{0,2}$/'],
            'branches.*.start' => ['required', 'integer', 'min:1', 'max:99999999'],
        ], [
            'branches.*.caseCode.regex' => 'A branch code is one to three digits and does not start with 0.',
        ]);

        DB::transaction(function () use ($data) {
            foreach ($data['series'] ?? [] as $i => $row) {
                $this->startAt($row['key'], (int) $row['start'], "series.$i.start");
            }

            foreach ($data['branches'] ?? [] as $i => $row) {
                $branch = FirmBranch::findOrFail($row['id']);
                $series = Numbering::caseSeries($branch);
                if ($row['caseCode'] !== $branch->caseCode()) {
                    if (Numbering::last($series) > 0) {
                        throw ValidationException::withMessages(["branches.$i.caseCode" => 'Case files have already been numbered with this branch code, so it can no longer change.']);
                    }
                    $taken = FirmBranch::where('id', '!=', $branch->id)->get()
                        ->contains(fn (FirmBranch $other) => $other->caseCode() === $row['caseCode']);
                    if ($taken) {
                        throw ValidationException::withMessages(["branches.$i.caseCode" => 'Another branch already uses this code.']);
                    }
                    $branch->update(['case_code' => $row['caseCode']]);
                }
                $this->startAt($series, (int) $row['start'], "branches.$i.start");
            }
        });

        return response()->json(['data' => $this->state()]);
    }

    /** Moves a series on so its next number is `$start`; never back. */
    private function startAt(string $series, int $start, string $field): void
    {
        $last = Numbering::last($series);
        if ($start === $last + 1) {
            return;
        }
        if ($start <= $last) {
            throw ValidationException::withMessages([$field => 'Numbers up to '.$last.' have already been given. The next number can only be '.($last + 1).' or higher.']);
        }
        Numbering::atLeast($series, $start - 1);
    }

    private function state(): array
    {
        return [
            'series' => collect(self::SERIES)->map(fn (string $label, string $key) => [
                'key' => $key,
                'label' => $label,
                'last' => Numbering::last($key),
                'next' => Numbering::peek($key),
                'example' => Numbering::format($key, 1),
            ])->values()->all(),
            'branches' => FirmBranch::orderBy('branch_number')->get()->map(fn (FirmBranch $branch) => [
                'id' => $branch->id,
                'name' => $branch->name,
                'active' => (bool) $branch->active,
                'caseCode' => $branch->caseCode(),
                'last' => Numbering::last(Numbering::caseSeries($branch)),
                'next' => Numbering::peek($branch->caseCode(), Numbering::caseSeries($branch)),
                'locked' => Numbering::last(Numbering::caseSeries($branch)) > 0,
            ])->all(),
        ];
    }
}

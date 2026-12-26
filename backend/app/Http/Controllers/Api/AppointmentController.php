<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The signed-in person's time-specific commitments (Global Header 2.7):
 * hearings, meetings and appointments.
 *
 *   GET    /appointments?from=&to=   their own, in that range (default today)
 *   POST   /appointments             add one
 *   PATCH  /appointments/{id}        change one of theirs
 *   DELETE /appointments/{id}        remove one of theirs
 */
class AppointmentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['from' => ['sometimes', 'date'], 'to' => ['sometimes', 'date']]);
        $from = isset($data['from']) ? now()->parse($data['from'])->startOfDay() : today();
        $to = isset($data['to']) ? now()->parse($data['to'])->endOfDay() : today()->endOfDay();
        $rows = Appointment::query()->where('user_id', $request->user()->id)
            ->where('starts_at', '<=', $to)->where('ends_at', '>=', $from)
            ->orderBy('starts_at')->limit(500)->get();

        return response()->json(['data' => $rows->map->toRow()->all()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $row = Appointment::query()->create([...$data, 'user_id' => $request->user()->id, 'created_by' => $request->user()->id]);

        // Saved from a SADEED AI draft the person reviewed: on the audit log as an AI operation (9.12).
        if ($request->boolean('via_ai')) {
            AuditLog::record($request->user(), 'ai.created', $row, ['kind' => 'appointment']);
        }

        return response()->json(['data' => $row->toRow()], 201);
    }

    public function update(Request $request, Appointment $appointment): JsonResponse
    {
        abort_unless($appointment->user_id === $request->user()->id, 404);
        $appointment->update($this->validated($request, true));

        return response()->json(['data' => $appointment->toRow()]);
    }

    public function destroy(Request $request, Appointment $appointment): JsonResponse
    {
        abort_unless($appointment->user_id === $request->user()->id, 404);
        $appointment->delete();

        return response()->json(['data' => ['ok' => true]]);
    }

    private function validated(Request $request, bool $partial = false): array
    {
        $some = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$some, 'string', 'max:255'],
            'kind' => [$some, Rule::in(Appointment::KINDS)],
            'starts_at' => [$some, 'date'],
            'ends_at' => [$some, 'date', 'after:starts_at'],
            'location' => ['sometimes', 'nullable', 'string', 'max:255'],
            'method' => ['sometimes', Rule::in(Appointment::METHODS)],
            'file_no' => ['sometimes', 'nullable', 'string', 'max:60'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);
    }
}

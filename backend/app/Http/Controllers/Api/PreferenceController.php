<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserPreference;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The signed-in person's own preferences, kept on the server so they follow
 * them to any device. They arrive with the profile at sign-in (/auth/me).
 *
 *   GET /preferences          everything kept, key => value
 *   PUT /preferences          { key, value } - a null value forgets the key
 */
class PreferenceController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => (object) UserPreference::allFor($request->user())]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:190'],
            'value' => ['present', 'nullable'],
        ]);
        // Kept exactly as sent (see DraftController::update).
        $data['value'] = array_key_exists('value', $raw = json_decode($request->getContent(), true) ?? []) ? $raw['value'] : $data['value'];
        $where = ['user_id' => $request->user()->id, 'key' => $data['key']];

        if ($data['value'] === null || $data['value'] === []) {
            UserPreference::query()->where($where)->delete();
        } else {
            // A layout is small; refuse anything that is not.
            abort_if(strlen(json_encode($data['value'])) > 20000, 422, 'That preference is too large to keep.');
            UserPreference::query()->updateOrCreate($where, ['value' => $data['value']]);
        }

        return response()->json(['data' => ['ok' => true]]);
    }
}

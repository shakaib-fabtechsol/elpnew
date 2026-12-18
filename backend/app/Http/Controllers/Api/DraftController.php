<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Draft;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Drafts saved on purpose with Save Draft - never autosaved (Part I 6.2).
 * Each belongs to the person who saved it, so it is there after signing out
 * or on another device, and nobody else can read it.
 *
 *   GET    /drafts               the person's drafts, newest first
 *   GET    /drafts/one?key=      one draft, or null
 *   PUT    /drafts               { key, label?, payload } - saves over the last
 *   DELETE /drafts?key=          gone once submitted or discarded
 */
class DraftController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $drafts = Draft::query()->where('user_id', $request->user()->id)->latest('updated_at')->get();

        return response()->json(['data' => $drafts->map->toRow()->all()]);
    }

    public function show(Request $request): JsonResponse
    {
        $key = $request->validate(['key' => ['required', 'string', 'max:190']])['key'];
        $draft = Draft::query()->where(['user_id' => $request->user()->id, 'key' => $key])->first();

        return response()->json(['data' => $draft?->toRow()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:190'],
            'label' => ['nullable', 'string', 'max:255'],
            'payload' => ['required', 'array'],
        ]);
        // Kept exactly as the form sent it: the request's own tidying (blank
        // text made null, spaces trimmed) would hand a different form back.
        $data['payload'] = json_decode($request->getContent(), true)['payload'] ?? $data['payload'];
        abort_if(strlen(json_encode($data['payload'])) > 500000, 422, 'This draft is too large to save.');

        $draft = Draft::query()->updateOrCreate(
            ['user_id' => $request->user()->id, 'key' => $data['key']],
            ['label' => $data['label'] ?? null, 'payload' => $data['payload']],
        );

        return response()->json(['data' => $draft->toRow()]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $key = $request->validate(['key' => ['required', 'string', 'max:190']])['key'];
        Draft::query()->where(['user_id' => $request->user()->id, 'key' => $key])->delete();

        return response()->json(['data' => ['ok' => true]]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The signed-in person's notices, for the bell.
 *
 *   GET  /notices          the latest 50, newest first
 *   POST /notices/read     every one read
 */
class NoticeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $notices = Notice::query()->where('user_id', $request->user()->id)->latest('id')->limit(50)->get();

        return response()->json(['data' => $notices->map->toRow()->all()]);
    }

    public function read(Request $request): JsonResponse
    {
        Notice::query()->where('user_id', $request->user()->id)->unread()->update(['read_at' => now()]);

        return response()->json(['data' => ['ok' => true]]);
    }
}

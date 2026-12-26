<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Message;
use App\Models\User;
use App\Services\Permissions\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The Inbox (Global Header 2.6): internal correspondence between users,
 * kept apart from external (email, WhatsApp). External channels arrive only
 * once the firm's accounts are connected; until then they say so.
 *
 *   GET   /messages?channel=&box=inbox|sent   one's own correspondence
 *   GET   /messages/summary                   unread counts and the latest few
 *   GET   /messages/recipients                who an internal message can go to
 *   POST  /messages                           send an internal message
 *   POST  /messages/{id}/read                 mark it read
 *   PATCH /messages/{id}                      link it to a client, case or service
 *   POST  /feedback                           a suggestion or issue, to the firm's administrators' Inbox
 */
class MessageController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'channel' => ['sometimes', Rule::in(Message::CHANNELS)],
            'box' => ['sometimes', Rule::in(['inbox', 'sent'])],
        ]);
        $user = $request->user();
        $sent = ($data['box'] ?? 'inbox') === 'sent';
        $rows = Message::query()->with(['sender', 'recipient'])
            ->where($sent ? 'sender_id' : 'recipient_id', $user->id)
            ->when($data['channel'] ?? null, fn ($query, $channel) => $query->where('channel', $channel))
            ->latest('id')->limit(300)->get();

        return response()->json(['data' => ['messages' => $rows->map->toRow()->all(), 'channels' => $this->channels()]]);
    }

    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $unread = Message::query()->where('recipient_id', $user->id)->whereNull('read_at')
            ->selectRaw('channel, count(*) as total')->groupBy('channel')->pluck('total', 'channel');
        $latest = Message::query()->with(['sender', 'recipient'])->where('recipient_id', $user->id)->latest('id')->limit(6)->get();

        return response()->json(['data' => [
            'unread' => ['internal' => (int) ($unread['internal'] ?? 0), 'external' => (int) (($unread['email'] ?? 0) + ($unread['whatsapp'] ?? 0))],
            'latest' => $latest->map->toRow()->all(),
            'channels' => $this->channels(),
        ]]);
    }

    public function recipients(Request $request): JsonResponse
    {
        $users = User::query()->whereKeyNot($request->user()->id)->orderBy('name')->get(['id', 'name']);

        return response()->json(['data' => $users->map(fn (User $user) => ['id' => $user->id, 'name' => $user->name])->all()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'recipient_id' => ['required', 'integer', 'exists:users,id', Rule::notIn([$request->user()->id])],
            'subject' => ['nullable', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:10000'],
            'related_type' => ['nullable', Rule::in(['client', 'case', 'service'])],
            'related_ref' => ['nullable', 'required_with:related_type', 'string', 'max:120'],
        ], ['recipient_id.not_in' => 'Choose someone other than yourself.']);
        $message = Message::query()->create([...$data, 'channel' => 'internal', 'sender_id' => $request->user()->id]);

        // Saved from a SADEED AI draft the person reviewed: on the audit log as an AI operation (9.12).
        if ($request->boolean('via_ai')) {
            AuditLog::record($request->user(), 'ai.created', $message, ['kind' => 'message']);
        }

        return response()->json(['data' => $message->load(['sender', 'recipient'])->toRow()], 201);
    }

    public function read(Request $request, Message $message): JsonResponse
    {
        abort_unless($message->recipient_id === $request->user()->id, 404);
        $message->read_at ??= now();
        $message->save();

        return response()->json(['data' => $message->load(['sender', 'recipient'])->toRow()]);
    }

    public function associate(Request $request, Message $message): JsonResponse
    {
        $user = $request->user();
        abort_unless(in_array($user->id, [$message->recipient_id, $message->sender_id], true), 404);
        $data = $request->validate([
            'related_type' => ['nullable', Rule::in(['client', 'case', 'service'])],
            'related_ref' => ['nullable', 'required_with:related_type', 'string', 'max:120'],
        ]);
        $message->update(['related_type' => $data['related_type'] ?? null, 'related_ref' => $data['related_type'] ? $data['related_ref'] : null]);

        return response()->json(['data' => $message->load(['sender', 'recipient'])->toRow()]);
    }

    /** Feedback from the account menu (Help & Resources): a message to whoever runs the firm's SADEED. */
    public function feedback(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(['suggestion', 'feedback', 'issue'])],
            'body' => ['required', 'string', 'max:5000'],
            'page' => ['nullable', 'string', 'max:300'],
        ]);
        $user = $request->user();
        $admins = User::query()->with('employee')->whereKeyNot($user->id)->get()->filter(fn (User $one) => Access::allows($one, 'firmSettings.edit'));
        $label = ['suggestion' => 'Suggestion', 'feedback' => 'Feedback', 'issue' => 'Issue report'][$data['kind']];
        foreach ($admins as $admin) {
            Message::query()->create([
                'channel' => 'internal', 'sender_id' => $user->id, 'recipient_id' => $admin->id,
                'subject' => $label.' from '.$user->name,
                'body' => $data['body'].(! empty($data['page']) ? "\n\nPage: ".$data['page'] : ''),
            ]);
        }
        AuditLog::record($user, 'feedback.sent', null, ['kind' => $data['kind'], 'to' => $admins->count()]);

        return response()->json(['data' => ['ok' => true, 'sentTo' => $admins->count()]], 201);
    }

    /** Whether the firm's email and WhatsApp accounts are connected yet. */
    private function channels(): array
    {
        return [
            'internal' => ['connected' => true],
            'email' => ['connected' => (bool) config('services.inbox.email'), 'note' => 'Waiting for the firm\'s email account to be connected.'],
            'whatsapp' => ['connected' => (bool) config('services.inbox.whatsapp'), 'note' => 'Waiting for the firm\'s WhatsApp Business account to be connected.'],
        ];
    }
}

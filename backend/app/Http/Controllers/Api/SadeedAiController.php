<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Schema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * SADEED AI (Global Header & Navigation 2.4): the one place every AI
 * capability is reached from.
 *
 *   POST /ai/assistant            ask { message, conversation_id?, capability? }
 *   POST /ai/smart-create         plain words -> a draft to review { text }
 *   GET  /ai/conversations        the person's History
 *   GET  /ai/conversations/{id}   one conversation
 *
 * Nothing is ever created here. Smart Create only proposes a draft; the
 * person reviews it and saves it through the ordinary endpoint, under their
 * own permissions (creation rules, 2.4). With no AI connected both answer
 * that it is unavailable, and Manual Create carries on without it.
 */
class SadeedAiController extends Controller
{
    public const CAPABILITIES = [
        'legal-research' => 'Legal Research', 'legal-drafting' => 'Legal Drafting', 'judgment-analysis' => 'Judgment Analysis',
        'case-intelligence' => 'Case Intelligence', 'document-intelligence' => 'Document Intelligence', 'legal-risk' => 'Legal Risk Analysis',
        'business-intelligence' => 'Business Intelligence', 'conflict-check' => 'Conflict Check',
    ];

    public function __construct(private AiClient $ai) {}

    public function assistant(Request $request): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
            'conversation_id' => ['nullable', 'integer'],
            'capability' => ['nullable', 'string', 'in:'.implode(',', array_keys(self::CAPABILITIES))],
        ]);
        $user = $request->user();
        $conversation = isset($data['conversation_id'])
            ? AiConversation::query()->where('user_id', $user->id)->findOrFail($data['conversation_id'])
            : null;

        if (! $this->ai->available()) {
            return response()->json(['data' => ['available' => false]]);
        }

        $history = collect($conversation?->messages ?? [])->take(-12)->map(fn ($m) => ['role' => $m['role'], 'text' => $m['text']])->all();
        try {
            $answer = $this->ai->json(
                $this->instructions($data['capability'] ?? null),
                json_encode(['earlier' => $history, 'question' => $data['message']], JSON_UNESCAPED_UNICODE),
                Schema::object(['answer' => Schema::string(), 'fileNo' => Schema::string(true)]),
            );
        } catch (AiUnavailable) {
            return response()->json(['data' => ['available' => false]]);
        }

        $messages = [
            ...($conversation?->messages ?? []),
            ['role' => 'user', 'text' => $data['message'], 'at' => now()->toIso8601String()],
            ['role' => 'assistant', 'text' => (string) ($answer['answer'] ?? ''), 'at' => now()->toIso8601String()],
        ];
        // A file is linked only when the person names one in what they wrote.
        $named = $this->namedFile($data['message'], $answer['fileNo'] ?? null);
        $conversation ??= new AiConversation(['user_id' => $user->id, 'title' => Str::limit($data['message'], 150)]);
        $conversation->fill(['messages' => $messages, 'file_no' => $conversation->file_no ?? $named])->save();

        return response()->json(['data' => ['available' => true, 'engine' => $this->ai->engine(), 'conversation' => $conversation->toRow(true)]]);
    }

    public function smartCreate(Request $request): JsonResponse
    {
        $data = $request->validate(['text' => ['required', 'string', 'max:2000']]);
        if (! $this->ai->available()) {
            return response()->json(['data' => ['available' => false]]);
        }

        try {
            $draft = $this->ai->json(
                $this->createInstructions(),
                json_encode(['today' => now()->toDateString(), 'now' => now()->format('H:i'), 'request' => $data['text']], JSON_UNESCAPED_UNICODE),
                Schema::object([
                    'kind' => Schema::string(false, ['task', 'appointment', 'time_entry', 'message', 'unknown']),
                    'title' => Schema::string(true),
                    'details' => Schema::string(true),
                    'fileNo' => Schema::string(true),
                    'date' => Schema::string(true),
                    'startTime' => Schema::string(true),
                    'endTime' => Schema::string(true),
                    'priority' => Schema::string(true, ['high', 'medium', 'low']),
                    'appointmentKind' => Schema::string(true, ['hearing', 'meeting', 'appointment']),
                    'location' => Schema::string(true),
                    'minutes' => Schema::number(true),
                    'billable' => Schema::boolean(),
                    'recipientName' => Schema::string(true),
                    'missing' => Schema::list(Schema::string()),
                ]),
            );
        } catch (AiUnavailable) {
            return response()->json(['data' => ['available' => false]]);
        }

        // A date or time the model could not have read correctly is dropped, not guessed.
        foreach (['date' => '/^\d{4}-\d{2}-\d{2}$/', 'startTime' => '/^\d{2}:\d{2}$/', 'endTime' => '/^\d{2}:\d{2}$/'] as $key => $pattern) {
            if (isset($draft[$key]) && ! preg_match($pattern, (string) $draft[$key])) {
                $draft[$key] = null;
            }
        }

        return response()->json(['data' => ['available' => true, 'engine' => $this->ai->engine(), 'draft' => $draft]]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $rows = AiConversation::query()->where('user_id', $request->user()->id)->latest('updated_at')->limit(50)->get();

        return response()->json(['data' => $rows->map->toRow()->all()]);
    }

    public function conversation(Request $request, int $id): JsonResponse
    {
        $row = AiConversation::query()->where('user_id', $request->user()->id)->findOrFail($id);

        return response()->json(['data' => $row->toRow(true)]);
    }

    private function namedFile(string $message, ?string $fileNo): ?string
    {
        return $fileNo && str_contains(strtoupper($message), strtoupper($fileNo)) ? $fileNo : null;
    }

    private function instructions(?string $capability): string
    {
        $focus = $capability ? ' The person chose '.self::CAPABILITIES[$capability].'.' : '';

        return 'You are SADEED AI, the assistant inside SADEED, a practice management system for a law firm in the Sultanate of Oman.'
            .$focus
            .' Answer in the language the question is written in, clearly and briefly. You have no access to the firm\'s records or to any legal database:'
            .' never invent case details, judgments, articles or citations; where an answer depends on Omani law, say what should be checked and against which law.'
            .' Your answer is guidance for a lawyer to review, never legal advice to a client.'
            .' Set fileNo only to a file number the person wrote in their question, otherwise null.';
    }

    private function createInstructions(): string
    {
        return 'Turn a SADEED user\'s request into ONE draft record for them to review. Kinds: task (something to do, possibly with a due date),'
            .' appointment (a hearing, meeting or appointment at a set time), time_entry (time already worked on a file, in minutes), message (an internal note to a colleague).'
            .' Use unknown if it is none of these. Dates as YYYY-MM-DD and times as HH:MM, worked out from today; never invent a file number, person, date or time that was not given - leave it null'
            .' and list what is still needed in missing. billable is true unless the request says otherwise.';
    }
}

<?php

namespace App\Services\Dashboard;

use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Schema;
use Illuminate\Support\Facades\Cache;

/**
 * AI Management Insights (Part III 10.5): what a category's rules found in
 * the records, put in a few short lines, each kept with its link to the
 * records behind it. The findings are the facts; nothing is added to them.
 *
 * The AI only rewords and ranks. Each line it gives back names the finding
 * it came from, and its level and link are copied from that finding - a line
 * naming no finding we gave is dropped - so every insight still opens the
 * records it is about ("link each finding to its underlying records ... rely
 * on verified system data"). The answer is kept for 30 minutes per category
 * and set of findings, so opening the dashboard does not ask the AI each time.
 * With no AI, or when it does not answer, the findings are shown as the rules
 * wrote them, and the insight says so.
 */
class Insights
{
    private const MAX = 5;

    private const LEVELS = ['risk' => 0, 'attention' => 1, 'watch' => 2];

    public function __construct(private AiClient $ai) {}

    /**
     * @param  list<array{level:string,text:string,link?:array}>  $findings
     * @return array{engine:string,items:list<array>,note:?string}
     */
    public function write(string $category, array $findings): array
    {
        $findings = array_values($findings);
        if ($findings === []) {
            return ['engine' => 'rules', 'items' => [], 'note' => null];
        }
        if (! $this->ai->available()) {
            return $this->rules($findings, 'AI is not switched on, so these were listed from the records by fixed rules.');
        }

        $key = 'dashboard-insights:'.$category.':'.md5(json_encode($findings));
        if ($kept = Cache::get($key)) {
            return $kept;
        }

        try {
            $answer = ['engine' => $this->ai->engine(), 'items' => $this->ask($findings), 'note' => null];
            Cache::put($key, $answer, now()->addMinutes(30));

            return $answer;
        } catch (AiUnavailable $down) {
            return $this->rules($findings, $down->getCode() === 429
                ? 'The AI usage limit has been reached for now, so these were listed from the records by fixed rules.'
                : 'The AI service could not be reached, so these were listed from the records by fixed rules.');
        }
    }

    /** The findings as the rules wrote them, most serious first. */
    private function rules(array $findings, string $note): array
    {
        $items = $findings;
        usort($items, fn ($a, $b) => (self::LEVELS[$a['level']] ?? 3) <=> (self::LEVELS[$b['level']] ?? 3));

        return ['engine' => 'rules', 'items' => $items, 'note' => $note];
    }

    /** @return list<array> */
    private function ask(array $findings): array
    {
        $max = self::MAX;
        $system = <<<TEXT
        You write the management insights on a law firm's dashboard in Oman, for its partners and managers.
        You are given numbered findings that the firm's system worked out from its own records. Each has a level (risk, attention, watch) and a text.

        Rules:
        - Rewrite the findings as at most {$max} short management sentences (one sentence each, under 30 words), the most important first.
        - Every item gives "finding": the number of the finding it comes from. One item per finding; you may leave out the least important.
        - Never add a fact, figure, date, name or cause that is not in that finding's text. Keep every figure exactly as given.
        - Plain English, no headings, no bullet characters.
        TEXT;

        $data = json_encode(array_map(fn ($f, $i) => ['finding' => $i, 'level' => $f['level'], 'text' => $f['text']], $findings, array_keys($findings)), JSON_UNESCAPED_UNICODE);

        $answer = $this->ai->json($system, "The findings, as JSON:\n".$data, Schema::object([
            'items' => Schema::list(Schema::object([
                'finding' => Schema::number(),
                'text' => Schema::string(),
            ])),
        ]));

        $items = [];
        $used = [];
        foreach (is_array($answer['items'] ?? null) ? $answer['items'] : [] as $item) {
            $index = $item['finding'] ?? null;
            $text = trim((string) ($item['text'] ?? ''));
            // Only a finding we gave, once, and with something said.
            if (! is_numeric($index) || (int) $index != $index || ! isset($findings[(int) $index]) || isset($used[(int) $index]) || $text === '') {
                continue;
            }
            $source = $findings[(int) $index];
            $used[(int) $index] = true;
            $items[] = array_filter([
                'level' => $source['level'],
                'text' => mb_substr($text, 0, 300),
                'link' => $source['link'] ?? null,
            ]);
            if (count($items) === self::MAX) {
                break;
            }
        }

        if ($items === []) {
            throw new AiUnavailable('The AI service returned no usable insight.');
        }

        return $items;
    }
}

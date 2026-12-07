<?php

namespace App\Services\Banking;

use App\Services\Ai\AiClient;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Documents\Standard\TextExtractor;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use ZipArchive;

/**
 * Reads a bank statement file into its period, balances and transactions.
 *
 *   Excel (.xlsx) / CSV   read directly: the row of column headings is found
 *                         (Date, Description, Reference, Debit/Credit or
 *                         Amount, Balance) and every dated row under it taken.
 *   PDF                   its text (pdftotext), each dated line taken; where
 *                         that finds nothing and an AI model is connected,
 *                         the model reads the statement instead.
 *
 * It only reads. Nothing is recorded in SADEED from what it finds.
 *
 * @phpstan-type Line array{date:string, description:string, reference:?string, amount:float, balance:?float}
 */
class StatementReader
{
    public function __construct(private TextExtractor $text, private AiClient $ai) {}

    /**
     * @return array{periodFrom:?string, periodTo:?string, openingBalance:?float, closingBalance:?float, lines:list<array>, method:string}
     *
     * @throws StatementUnreadable
     */
    public function read(UploadedFile $file): array
    {
        $extension = strtolower($file->getClientOriginalExtension());

        $result = match (true) {
            in_array($extension, ['xlsx'], true) => $this->fromRows($this->xlsxRows($file->getRealPath()), 'excel'),
            in_array($extension, ['csv', 'txt'], true) => $this->fromRows($this->csvRows($file->getRealPath()), 'csv'),
            $extension === 'pdf' => $this->fromPdf($file),
            default => throw new StatementUnreadable('Upload the statement as a PDF, Excel (.xlsx) or CSV file.'),
        };

        if (! $result['lines']) {
            throw new StatementUnreadable('No transactions could be read from this file. Check that it is the bank\'s statement with a date and an amount on each transaction.');
        }

        $dates = array_column($result['lines'], 'date');
        $result['periodFrom'] ??= min($dates);
        $result['periodTo'] ??= max($dates);

        return $result;
    }

    /* ----------------------------------------------------------- tables */

    /** @param list<list<string>> $rows */
    private function fromRows(array $rows, string $method): array
    {
        $header = null;
        $columns = [];
        $opening = null;
        $closing = null;
        $periodFrom = null;
        $periodTo = null;
        $lines = [];

        foreach ($rows as $row) {
            $cells = array_map(fn ($c) => trim((string) $c), $row);
            $joined = mb_strtolower(implode(' ', $cells));
            if ($joined === '') {
                continue;
            }

            if ($header === null) {
                $found = $this->headings($cells);
                if ($found) {
                    $header = $cells;
                    $columns = $found;

                    continue;
                }
                // Facts above the table: the period and the balances.
                if (str_contains($joined, 'opening balance')) {
                    $opening = $this->lastNumber($cells) ?? $opening;
                } elseif (str_contains($joined, 'closing balance')) {
                    $closing = $this->lastNumber($cells) ?? $closing;
                } elseif (str_contains($joined, 'period') || str_contains($joined, 'from')) {
                    $dates = array_values(array_filter(array_map(fn ($c) => $this->date($c), $cells)));
                    if (! $dates && preg_match_all('/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2} [A-Za-z]{3,9} \d{4}/', implode(' ', $cells), $m)) {
                        $dates = array_values(array_filter(array_map(fn ($c) => $this->date($c), $m[0])));
                    }
                    if (count($dates) >= 2) {
                        [$periodFrom, $periodTo] = [$dates[0], $dates[1]];
                    }
                }

                continue;
            }

            $date = $this->date($cells[$columns['date']] ?? '');
            $description = $columns['description'] !== null ? ($cells[$columns['description']] ?? '') : '';
            if (! $date) {
                if (str_contains($joined, 'opening balance')) {
                    $opening = $this->lastNumber($cells) ?? $opening;
                } elseif (str_contains($joined, 'closing balance')) {
                    $closing = $this->lastNumber($cells) ?? $closing;
                }

                continue;
            }
            if (preg_match('/^(opening|closing) balance/i', $description)) {
                $value = $columns['balance'] !== null ? $this->number($cells[$columns['balance']] ?? '') : $this->lastNumber($cells);
                str_starts_with(strtolower($description), 'opening') ? $opening = $value : $closing = $value;

                continue;
            }

            if ($columns['amount'] !== null) {
                $amount = $this->number($cells[$columns['amount']] ?? '');
                if ($amount !== null && $columns['type'] !== null && preg_match('/^(dr|debit|d)$/i', $cells[$columns['type']] ?? '')) {
                    $amount = -abs($amount);
                }
            } else {
                $debit = $columns['debit'] !== null ? $this->number($cells[$columns['debit']] ?? '') : null;
                $credit = $columns['credit'] !== null ? $this->number($cells[$columns['credit']] ?? '') : null;
                $amount = $credit ? abs($credit) : ($debit ? -abs($debit) : null);
            }
            if ($amount === null || abs($amount) < 0.0005) {
                continue;
            }

            $lines[] = [
                'date' => $date,
                'description' => mb_substr($description !== '' ? $description : 'Bank transaction', 0, 255),
                'reference' => $columns['reference'] !== null ? (mb_substr($cells[$columns['reference']] ?? '', 0, 80) ?: null) : null,
                'amount' => round($amount, 3),
                'balance' => $columns['balance'] !== null ? $this->number($cells[$columns['balance']] ?? '') : null,
            ];
        }

        return [
            'periodFrom' => $periodFrom, 'periodTo' => $periodTo,
            'openingBalance' => $opening, 'closingBalance' => $closing,
            'lines' => $lines, 'method' => $method,
        ];
    }

    /** Which column holds what, when this row is the row of headings. */
    private function headings(array $cells): ?array
    {
        $find = function (string $pattern, array $skip = []) use ($cells): ?int {
            foreach ($cells as $i => $cell) {
                if (! in_array($i, $skip, true) && preg_match($pattern, mb_strtolower($cell))) {
                    return $i;
                }
            }

            return null;
        };

        $date = $find('/^(transaction |txn |value |posting |booking )?date$/');
        if ($date === null) {
            return null;
        }
        $debit = $find('/debit|withdrawal|money out|^dr$/');
        $credit = $find('/credit|deposit|money in|^cr$/');
        $amount = $find('/^amount/');
        if ($amount === null && $debit === null && $credit === null) {
            return null;
        }

        return [
            'date' => $date,
            'description' => $find('/description|details|narrative|particulars|transaction$|remarks/', [$date]),
            'reference' => $find('/ref|cheque|chq/'),
            'debit' => $debit,
            'credit' => $credit,
            'amount' => $amount,
            'type' => $find('/^(type|dr\/cr|cr\/dr)$/'),
            'balance' => $find('/balance/'),
        ];
    }

    /** @return list<list<string>> */
    private function csvRows(string $path): array
    {
        $rows = [];
        $handle = fopen($path, 'r');
        if (! $handle) {
            throw new StatementUnreadable('The file could not be opened.');
        }
        $first = fgets($handle);
        $delimiter = substr_count((string) $first, ';') > substr_count((string) $first, ',') ? ';' : ',';
        rewind($handle);
        while (($row = fgetcsv($handle, 0, $delimiter, '"', '\\')) !== false) {
            $row[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) ($row[0] ?? ''));
            $rows[] = $row;
        }
        fclose($handle);

        return $rows;
    }

    /**
     * The first worksheet of an .xlsx file, read straight out of its XML -
     * cells as text, dates as Excel's day numbers (read as dates later).
     *
     * @return list<list<string>>
     */
    private function xlsxRows(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new StatementUnreadable('The Excel file could not be opened. Save it as .xlsx or CSV and try again.');
        }

        $strings = [];
        if (($xml = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
            $doc = simplexml_load_string($xml);
            foreach ($doc->si as $si) {
                $strings[] = isset($si->t) ? (string) $si->t : implode('', array_map(fn ($r) => (string) $r->t, iterator_to_array($si->r, false)));
            }
        }

        $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
        if ($sheet === false) {
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = $zip->getNameIndex($i);
                if (str_starts_with($name, 'xl/worksheets/sheet')) {
                    $sheet = $zip->getFromName($name);
                    break;
                }
            }
        }
        $zip->close();
        if ($sheet === false) {
            throw new StatementUnreadable('The Excel file has no worksheet.');
        }

        $rows = [];
        $doc = simplexml_load_string($sheet);
        foreach ($doc->sheetData->row as $row) {
            $cells = [];
            foreach ($row->c as $c) {
                $ref = (string) $c['r'];
                $column = $this->columnIndex(preg_replace('/\d+/', '', $ref));
                $type = (string) $c['t'];
                $value = match ($type) {
                    's' => $strings[(int) $c->v] ?? '',
                    'inlineStr' => (string) ($c->is->t ?? ''),
                    default => (string) $c->v,
                };
                $cells[$column] = $value;
            }
            if ($cells) {
                $max = max(array_keys($cells));
                $rows[] = array_map(fn ($i) => $cells[$i] ?? '', range(0, $max));
            }
        }

        return $rows;
    }

    private function columnIndex(string $letters): int
    {
        $index = 0;
        foreach (str_split(strtoupper($letters)) as $letter) {
            $index = $index * 26 + (ord($letter) - 64);
        }

        return $index - 1;
    }

    /* ------------------------------------------------------------- PDF */

    private function fromPdf(UploadedFile $file): array
    {
        $reason = null;
        try {
            $text = $this->text->extract($file, true)['text'];
            $parsed = $this->fromText($text);
            if ($parsed['lines']) {
                return $parsed;
            }
        } catch (OcrUnavailable $e) {
            $reason = $e->getMessage();
        }

        if ($this->ai->available()) {
            return $this->fromAi($file);
        }

        throw new StatementUnreadable($reason
            ? 'This PDF could not be read on the server ('.$reason.'). Import the statement as Excel or CSV instead.'
            : 'No transactions could be read from this PDF. Import the statement as Excel or CSV instead.');
    }

    /** Dated lines of a statement's text, signed by the running balance where there is one. */
    private function fromText(string $text): array
    {
        $lines = [];
        $opening = null;
        $closing = null;
        $previous = null;
        $periodFrom = null;
        $periodTo = null;
        $datePattern = '(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[ \-][A-Za-z]{3}[ \-]\d{2,4})';

        foreach (preg_split('/\R/', $text) as $raw) {
            $line = trim($raw);
            if ($line === '') {
                continue;
            }
            $lower = mb_strtolower($line);
            $numbers = $this->numbersIn($line);
            if (str_contains($lower, 'opening balance') && $numbers) {
                $opening = end($numbers);
                $previous = $opening;

                continue;
            }
            if (str_contains($lower, 'closing balance') && $numbers) {
                $closing = end($numbers);

                continue;
            }
            if (! $periodFrom && preg_match('/(period|from)\D*'.$datePattern.'\s*(to|-|–)\s*'.$datePattern.'/i', $line, $m)) {
                $periodFrom = $this->date($m[2]);
                $periodTo = $this->date($m[4]);

                continue;
            }
            if (! preg_match('/^'.$datePattern.'\s+(.*)$/', $line, $m)) {
                continue;
            }
            $date = $this->date($m[1]);
            $rest = $m[2];
            $amounts = $this->numbersIn($rest, true);
            if (! $date || ! $amounts) {
                continue;
            }
            $balance = count($amounts) >= 2 ? end($amounts) : null;
            $amount = count($amounts) >= 2 ? $amounts[count($amounts) - 2] : $amounts[0];
            $description = trim(preg_replace('/[\-(]?[\d,]+\.\d{2,3}\)?\s*(CR|DR)?/i', '', $rest));
            if ($balance !== null && $previous !== null) {
                $amount = round($balance - $previous, 3);
            } elseif (preg_match('/\bDR\b|debit|charge|fee|withdrawal/i', $rest) && $amount > 0) {
                $amount = -$amount;
            }
            $previous = $balance ?? $previous;
            $reference = preg_match('/\b(?:REF[:.]?\s*)?([A-Z]{2,5}-?\d{3,})\b/', $description, $r) ? $r[1] : null;

            $lines[] = [
                'date' => $date,
                'description' => mb_substr(preg_replace('/\s{2,}/', ' ', $description) ?: 'Bank transaction', 0, 255),
                'reference' => $reference,
                'amount' => $amount,
                'balance' => $balance,
            ];
        }

        return [
            'periodFrom' => $periodFrom, 'periodTo' => $periodTo,
            'openingBalance' => $opening, 'closingBalance' => $closing,
            'lines' => array_values(array_filter($lines, fn ($l) => abs($l['amount']) >= 0.0005)),
            'method' => 'pdf-text',
        ];
    }

    private function fromAi(UploadedFile $file): array
    {
        $nullable = fn (string $type) => ['type' => [$type, 'null']];
        $schema = [
            'type' => 'object',
            'additionalProperties' => false,
            'required' => ['periodFrom', 'periodTo', 'openingBalance', 'closingBalance', 'transactions'],
            'properties' => [
                'periodFrom' => $nullable('string'),
                'periodTo' => $nullable('string'),
                'openingBalance' => $nullable('number'),
                'closingBalance' => $nullable('number'),
                'transactions' => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'additionalProperties' => false,
                        'required' => ['date', 'description', 'reference', 'amount', 'balance'],
                        'properties' => [
                            'date' => ['type' => 'string'],
                            'description' => ['type' => 'string'],
                            'reference' => $nullable('string'),
                            'amount' => ['type' => 'number'],
                            'balance' => $nullable('number'),
                        ],
                    ],
                ],
            ],
        ];

        try {
            $answer = $this->ai->json(
                'You read bank statements. Return exactly what the statement says; never invent a transaction. Dates as YYYY-MM-DD. amount is positive for money in (credit) and negative for money out (debit).',
                'Extract the statement period, opening and closing balance, and every transaction from this bank statement.',
                $schema,
                $file,
            );
        } catch (\Throwable) {
            throw new StatementUnreadable('The statement could not be read. Import it as Excel or CSV instead.');
        }

        $lines = [];
        foreach ($answer['transactions'] ?? [] as $t) {
            $date = $this->date((string) ($t['date'] ?? ''));
            if (! $date || ! is_numeric($t['amount'] ?? null) || abs((float) $t['amount']) < 0.0005) {
                continue;
            }
            $lines[] = [
                'date' => $date,
                'description' => mb_substr((string) ($t['description'] ?? '') ?: 'Bank transaction', 0, 255),
                'reference' => isset($t['reference']) ? mb_substr((string) $t['reference'], 0, 80) : null,
                'amount' => round((float) $t['amount'], 3),
                'balance' => is_numeric($t['balance'] ?? null) ? round((float) $t['balance'], 3) : null,
            ];
        }

        return [
            'periodFrom' => $this->date((string) ($answer['periodFrom'] ?? '')),
            'periodTo' => $this->date((string) ($answer['periodTo'] ?? '')),
            'openingBalance' => is_numeric($answer['openingBalance'] ?? null) ? (float) $answer['openingBalance'] : null,
            'closingBalance' => is_numeric($answer['closingBalance'] ?? null) ? (float) $answer['closingBalance'] : null,
            'lines' => $lines,
            'method' => 'ai',
        ];
    }

    /* ---------------------------------------------------------- values */

    /** A date in any of the ways statements write one, as Y-m-d. */
    public function date(string $value): ?string
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }
        // Excel's day number (1 = 1900-01-01, counting its leap-year bug).
        if (preg_match('/^\d{5}(\.\d+)?$/', $value)) {
            return CarbonImmutable::create(1899, 12, 30)->addDays((int) $value)->format('Y-m-d');
        }
        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y', 'd.m.Y', 'd/m/y', 'd-m-y', 'd M Y', 'd-M-Y', 'd M y', 'd-M-y', 'j M Y', 'd F Y', 'Y-m-d H:i:s'] as $format) {
            try {
                $date = CarbonImmutable::createFromFormat('!'.$format, $value);
            } catch (\Throwable) {
                continue;
            }
            if ($date && $date->format($format) === $value || $date && strcasecmp($date->format($format), $value) === 0) {
                return $date->format('Y-m-d');
            }
        }

        return null;
    }

    /** "1,250.500", "(15.000)", "-15", "15.000 DR" -> a number; anything else null. */
    public function number(string $value): ?float
    {
        $value = trim(str_replace(["\u{00A0}", ' ', 'OMR', 'RO'], '', $value));
        if ($value === '') {
            return null;
        }
        $negative = str_starts_with($value, '(') && str_ends_with($value, ')') || preg_match('/DR$/i', $value);
        $value = preg_replace('/(CR|DR)$/i', '', trim($value, '()'));
        $value = str_replace(',', '', $value);
        if (! is_numeric($value)) {
            return null;
        }

        return round($negative ? -abs((float) $value) : (float) $value, 3);
    }

    private function lastNumber(array $cells): ?float
    {
        foreach (array_reverse($cells) as $cell) {
            if (($n = $this->number((string) $cell)) !== null) {
                return $n;
            }
        }

        return null;
    }

    /** Amounts written with decimals in a line of text. @return list<float> */
    private function numbersIn(string $text, bool $decimalsOnly = false): array
    {
        preg_match_all($decimalsOnly ? '/\(?-?[\d,]+\.\d{2,3}\)?/' : '/\(?-?[\d,]+(\.\d+)?\)?/', $text, $m);

        return array_values(array_filter(array_map(fn ($n) => $this->number($n), $m[0]), fn ($n) => $n !== null));
    }
}

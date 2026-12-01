<?php

namespace App\Services\Documents\Standard;

use Illuminate\Http\UploadedFile;

/**
 * Reads a client's papers without AI into Add New Client's fields:
 *
 *   Commercial Registration   the CR number, the names, the legal type, its
 *                             expiry, the registration date, e-mail, mobile
 *   Power of Attorney         its number and expiry; the company's CR number
 *                             or the individual's name and civil ID
 *   Identity Card / Passport  an individual's names, number and expiry
 *                             (read as the employee papers are)
 *
 * Each value comes with how sure the reading is, as the employee papers do,
 * so the form marks the unsure ones for review.
 */
final class ClientPaperReader
{
    private const LABELLED = 90;

    private const KEYWORD = 75;

    /** The papers read here (keys of the Documents step's cards). */
    public const TYPES = ['cr', 'poa', 'identity'];

    public function __construct(private TextExtractor $extractor, private StandardPaperReader $papers) {}

    /** @throws OcrUnavailable */
    public function read(UploadedFile $file, ?string $typeKey = null): array
    {
        $text = $this->extractor->extract($file);
        $read = $this->readText($text['text'], $text['mrzText'], $typeKey);
        // An ID card or passport photographed: read as the employee papers
        // are, every reading of it agreeing on each value.
        if ($read['typeKey'] === 'identity' && ! empty($text['variants'])) {
            $readings = array_map(
                fn (string $one) => $this->identity($one, $text['mrzText']),
                [$text['text'], ...$text['variants']]
            );
            $read['fields'] = StandardPaperReader::agree($readings, [1, 1, 0.75]);
        }

        return [...$read, 'method' => $text['method']];
    }

    public function readText(string $text, string $mrzText = '', ?string $typeKey = null): array
    {
        $plain = $this->normalise($text);
        $kind = in_array($typeKey, self::TYPES, true) ? $typeKey : $this->classify($plain);

        $fields = match ($kind) {
            'cr' => $this->commercialRegistration($plain),
            'poa' => $this->powerOfAttorney($plain),
            'identity' => $this->identity($text, $mrzText),
            default => [],
        };

        return ['typeKey' => $kind ?? 'other', 'fields' => $fields, 'engine' => 'standard'];
    }

    /** Which client paper this text is (cr, poa, identity), without reading its fields. */
    public function kindOf(string $text): ?string
    {
        return $this->classify($this->normalise($text));
    }

    private function classify(string $text): ?string
    {
        return match (true) {
            (bool) preg_match('/commercial\s*registration\s*certificate|شهادة السجل التجاري|سجل تجاري\s*رقم\s*\d/iu', $text)
                && ! preg_match('/وكالة محاماة|power\s*of\s*attorney/iu', $text) => 'cr',
            (bool) preg_match('/وكالة|power\s*of\s*attorney/iu', $text) => 'poa',
            (bool) preg_match('/passport|civil\s*id|identity|national\s*id|الرقم المدني|جواز/iu', $text) => 'identity',
            default => null,
        };
    }

    /* ------------------------------------------------------------ the papers */

    private function commercialRegistration(string $text): array
    {
        $fields = [];
        $this->put($fields, 'referenceNo', $this->match($text, '/(?:registration\s*number|cr\s*(?:no\.?|number)|رقم السجل)\s*[:\-]?\s*(\d{5,10})/iu'));
        // The registered name in English: the line under "Registration Name".
        $this->put($fields, 'nameEn', $this->match($text, '/registration\s*name[^\n]*\n\s*([A-Z][A-Za-z0-9 &().,\'\/-]{3,120})/iu'));
        $this->put($fields, 'nameAr', $this->arabicRegistrationName($text), self::KEYWORD);

        $legal = $this->match($text, '/legal\s*type\s+([A-Za-z][A-Za-z ]{2,40}?)\s+(?=\p{Arabic}|\n|$)/iu');
        if ($legal !== null) {
            $fields['type'] = [
                'value' => preg_match('/company|llc|saog|saoc|spc|branch|partnership|establishment|enterprise/i', $legal) ? 'Company' : 'Other Entity',
                'confidence' => self::LABELLED,
            ];
        }

        $date = '(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})';
        $this->putDate($fields, 'referenceExpiry', $this->match($text, '/expiry\s*date\s+'.$date.'/iu'));
        $this->putDate($fields, 'registrationDate', $this->match($text, '/registration\s*date\s+'.$date.'/iu'));

        if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $text, $m) && ! preg_match('/gov\.om$/i', $m[0])) {
            $fields['emails'] = ['value' => [mb_strtolower($m[0])], 'confidence' => self::LABELLED];
        }
        if (preg_match('/(?:mobile|هاتف نقال)[^\n]*\n[^\n]*?\b(968)\s?(\d{8})\b/iu', $text, $m)) {
            $fields['phones'] = ['value' => ['+968 '.substr($m[2], 0, 4).' '.substr($m[2], 4)], 'confidence' => self::LABELLED];
        }
        $this->put($fields, 'tin', $this->match($text, '/tax\s*identification\s*number\s+(\d{5,15})/iu'));

        return $fields;
    }

    private function powerOfAttorney(string $text): array
    {
        $fields = [];
        // The deed's number stands on a line of its own near the top.
        if (preg_match('/^\s*(\d{9,15})\s*$/mu', $text, $m)) {
            $fields['poaNo'] = ['value' => $m[1], 'confidence' => self::KEYWORD];
        }
        $date = '(\d{4}\/\d{1,2}\/\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4})';
        $expiry = $this->match($text, '/(?:تاريخ\s*[إا]نتهاء\s*الوكالة|valid\s*until|expiry\s*date)(?:[^\d]{0,40}\n){0,3}[^\d]{0,40}'.$date.'/iu')
            ?? $this->match($text, '/حتى\s*تاريخ\s*\.?\s*'.$date.'/u');
        $this->putDate($fields, 'poaExpiry', $expiry);
        if (isset($fields['poaExpiry'])) {
            $fields['poaStatus'] = ['value' => 'Available', 'confidence' => self::LABELLED];
        }
        // Valid throughout the Sultanate: for every branch.
        if (preg_match('/داخل\s*سلطنة\s*عمان|throughout\s*the\s*sultanate/iu', $text)) {
            $fields['poaBranch'] = ['value' => 'All Branches', 'confidence' => self::KEYWORD];
        }

        // Given by a company (its CR number), or by a person (name and civil ID).
        if ($cr = $this->match($text, '/سجل\s*تجاري\s*رقم\s*[\/:]?\s*(\d{5,10})/u')) {
            $fields['referenceNo'] = ['value' => $cr, 'confidence' => self::LABELLED];
            $fields['type'] = ['value' => 'Company', 'confidence' => self::KEYWORD];
        } elseif (preg_match('/(\d{6,10})\s+الرقم المدني[^\n]*?([\p{Arabic} ]{6,80}?)\s+الطرف الأول/u', $text, $m)) {
            $fields['referenceNo'] = ['value' => $m[1], 'confidence' => self::LABELLED];
            $fields['nameAr'] = ['value' => trim(preg_replace('/^.*?الجنسية\s+\p{Arabic}+\s+/u', '', $m[2])), 'confidence' => self::KEYWORD];
            $fields['type'] = ['value' => 'Individual', 'confidence' => self::KEYWORD];
        }

        return $fields;
    }

    /** An identity card or passport, read as the employee papers are, under the client's field names. */
    private function identity(string $text, string $mrzText): array
    {
        $read = $this->papers->readText($text, $mrzText);
        $map = [
            'employeeName' => 'nameEn', 'arabicName' => 'nameAr',
            'civilId' => 'referenceNo', 'idExpiry' => 'referenceExpiry',
            'passportNumber' => 'passportNumber', 'passportExpiry' => 'passportExpiry',
        ];
        $fields = ['type' => ['value' => 'Individual', 'confidence' => self::LABELLED]];
        foreach ($map as $from => $to) {
            if (isset($read['fields'][$from])) {
                $fields[$to] = $read['fields'][$from];
            }
        }
        // A passport holder with no civil ID is known by the passport.
        if (! isset($fields['referenceNo']) && isset($fields['passportNumber'])) {
            $fields['referenceNo'] = $fields['passportNumber'];
            if (isset($fields['passportExpiry'])) {
                $fields['referenceExpiry'] = $fields['passportExpiry'];
            }
        }
        unset($fields['passportNumber'], $fields['passportExpiry']);

        return $fields;
    }

    /**
     * The registered name in Arabic, from the line between the CR number and
     * "Registration Name". PDF text gives a right-to-left line in the order it
     * is drawn - its phrases and brackets the other way round - so they are
     * put back: "( فرع عمان الرئيسي )فرع عمان- بنك ابوظبي الأول" reads
     * "بنك ابوظبي الأول - فرع عمان (فرع عمان الرئيسي)".
     */
    private function arabicRegistrationName(string $text): ?string
    {
        if (! preg_match('/registration\s*number[^\n]*\n\s*([^\n]*\p{Arabic}[^\n]*)\n[^\n]*registration\s*name/iu', $text, $m)) {
            return null;
        }
        $line = trim($m[1]);
        $parts = array_map('trim', preg_split('/\s*-\s*/u', $line));
        $parts = array_map(
            fn ($part) => trim(preg_replace('/^\(\s*([^)]*?)\s*\)\s*(.+)$/u', '$2 ($1)', $part)),
            array_reverse(array_filter($parts, fn ($part) => $part !== ''))
        );

        return implode(' - ', $parts) ?: null;
    }

    /* ------------------------------------------------------------ bookkeeping */

    private function match(string $text, string $pattern): ?string
    {
        return preg_match($pattern, $text, $m) ? trim($m[1]) : null;
    }

    private function put(array &$fields, string $key, ?string $value, int $confidence = self::LABELLED): void
    {
        if ($value !== null && $value !== '') {
            $fields[$key] = ['value' => $value, 'confidence' => $confidence];
        }
    }

    private function putDate(array &$fields, string $key, ?string $raw): void
    {
        if ($raw && ($date = StandardPaperReader::date(str_replace('/', '-', preg_match('/^\d{4}/', $raw) ? $raw : implode('-', array_reverse(explode('/', $raw))))))) {
            $fields[$key] = ['value' => $date, 'confidence' => self::LABELLED];
        }
    }

    private function normalise(string $text): string
    {
        $text = preg_replace('/[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{061C}\x{0640}]/u', '', $text) ?? $text;
        if (class_exists(\Normalizer::class) && preg_match('/[\x{FB50}-\x{FDFF}\x{FE70}-\x{FEFF}]/u', $text)) {
            $text = \Normalizer::normalize($text, \Normalizer::FORM_KC) ?: $text;
        }
        $text = strtr($text, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']);
        $text = preg_replace('/[ \t\x{00A0}]+/u', ' ', $text);

        return implode("\n", array_values(array_filter(array_map('trim', preg_split('/\R/u', $text)), fn ($line) => $line !== '')));
    }
}

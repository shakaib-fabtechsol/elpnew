<?php

namespace App\Services\Documents\Standard;

use Illuminate\Http\UploadedFile;

/**
 * Reads an employee's paper without AI: the text is taken off it (PDF text
 * or OCR, see TextExtractor), a passport's or ID card's machine-readable zone
 * is decoded with its check digits (Mrz), and the rest is found by the labels
 * printed beside each value and by the patterns the values themselves follow.
 *
 * Five papers are read this way: the Civil ID, the passport, the lawyer card,
 * the employment contract and the CV. The answer has the same shape as the AI
 * reading (EmployeePaperReader) - each value with how sure the reading is -
 * so Add Employee puts every value into its own editable field, marked for
 * review where the reading is unsure, and nothing is saved until the person
 * adding the employee saves.
 *
 *   98  a machine-readable value whose check digit passed
 *   90  a value found beside its printed label
 *   75  a value worked out from a keyword (a court level, a contract term)
 *   65  a value found by its pattern alone, with no label to vouch for it
 */
final class StandardPaperReader
{
    /** The papers read by these rules (keys of documentIntake.js INTAKE_TYPES). */
    public const TYPES = ['civilId', 'passport', 'lawyerCard', 'contract', 'cv'];

    /**
     * The labels of a birth date and of an expiry. OCR cuts a word short
     * where something is printed close beside it ("Date of Birt"), so the
     * end of each word may be missing.
     */
    private const BIRTH = 'date\s*of\s*bi?rt?h?|birth\s*date|d\.?o\.?b|تاريخ الميلاد';

    private const EXPIRY = 'expi?r?y?\s*date|date\s*of\s*expi?r?y?|expi?ry|expires|valid\s*(?:until|till|thru)|تاريخ الانتهاء|تاريخ الإنتهاء|صالحة? حتى';

    /**
     * The label of an ID card's number: an Omani civil number, or the
     * national number on another country's identity card. The words of a
     * small label are often misread ("Civlio No."), so they may be cut.
     */
    private const ID_NUMBER = 'civ\S{0,4}\s*(?:id\s*)?(?:no\.?|number)|civil\s*id|national\s*id\s*(?:no\.?|number)?|(?<![a-z])id\s*(?:no\.?|number)|الرقم المدني|الرقم القومي|رقم الهوية';

    private const LABELLED = 90;

    /** Near its label but not right beside it: just enough not to be marked for review. */
    private const NEAR = 80;

    private const KEYWORD = 75;

    private const PATTERN = 65;

    /** The form's own option lists (frontend lib/constants.js, PersonalExtras.jsx). */
    private const JOB_TITLES = [
        'Judicial' => ['Founding Partner', 'Managing Partner', 'Partner', 'Legal Consultant', 'Legal Associate', 'Trainee Lawyer', 'Legal Intern', 'Lawyer'],
        'Administrative' => ['Administrative Assistant', 'Administrative Intern', 'Administrator', 'HR Officer', 'IT Officer'],
        'Financial / Accounting' => ['Senior Accountant', 'Accounting Intern', 'Finance Officer', 'Accountant'],
    ];

    private const LANGUAGES = ['Arabic', 'English', 'French', 'Hindi', 'Urdu', 'Swahili', 'Persian', 'German', 'Spanish', 'Chinese'];

    /** The headings of a CV's sections, in English and Arabic. */
    private const CV_HEADINGS = 'profile|professional profile|summary|professional summary|objective|experience|work experience|professional experience|employment history|education|qualifications|professional qualifications|skills|core skills|languages|references|personal information|نبذة مهنية|نبذة عني|الملخص المهني|الخبرة المهنية|الخبرات العملية|الخبرات|المؤه(?:لا|ال)ت(?: الأكاديمية| العلمية)?|التعليم|المهارات|اللغات|البيانات الشخصية';

    /** The languages as an Arabic CV names them (the first one is the article-less form too). */
    private const ARABIC_LANGUAGES = [
        'Arabic' => 'اللغة العربية|(?<!\p{L})العربية(?!\p{L})',
        'English' => 'الإنجليزية|الانجليزية|الإنكليزية',
        'French' => 'الفرنسية',
        'Hindi' => 'الهندية',
        'Urdu' => 'الأوردية|الاردية|الأردية',
        'Persian' => 'الفارسية',
        'German' => 'الألمانية',
        'Spanish' => 'الإسبانية',
        'Chinese' => 'الصينية',
    ];

    /**
     * Titles CVs and contracts use that the form does not list, as the
     * nearest title it does.
     */
    private const TITLE_ALIASES = [
        '\blegal\s+(?:counsel|advis[eo]r)\b|\bcounsel\b|مستشار قانوني' => 'Legal Consultant',
        '\b(?:advocate|attorney)\b|(?<!\p{L})محام(?:ي|ٍ)?(?!\p{L})' => 'Lawyer',
        '(?<!\p{L})محاسب(?!\p{L})' => 'Accountant',
    ];

    public function __construct(private TextExtractor $extractor) {}

    public static function reads(?string $typeKey): bool
    {
        return in_array($typeKey, self::TYPES, true);
    }

    /**
     * @return array{typeKey:string,fields:array<string,array{value:mixed,confidence:int}>,qualification:?array<string,string>,engine:string,method:string}
     *
     * @throws OcrUnavailable
     */
    public function read(UploadedFile $file, ?string $typeKey = null): array
    {
        $text = $this->extractor->extract($file);
        $read = $this->readText($text['text'], $text['mrzText'], $typeKey);

        // Where the paper was read more than once (a photographed card), each
        // reading is read the same way, as the same kind of paper, and every
        // field takes the value most readings agree on.
        $others = array_map(
            fn (string $variant) => $this->readText($variant, $text['mrzText'], $read['typeKey'] === 'other' ? $typeKey : $read['typeKey'])['fields'],
            $text['variants'] ?? []
        );
        if ($others) {
            // The scattered-text reading puts a label beside whatever print
            // lies near it: it counts for less than the other two.
            $read['fields'] = self::agree([$read['fields'], ...$others], [1, 1, 0.75]);
            if ($read['typeKey'] === 'other' && ! $typeKey && $read['fields']) {
                $read['typeKey'] = $this->classify($this->normalise(implode("\n", [$text['text'], ...$text['variants']])), null) ?? 'other';
            }
        }

        return [...$read, 'method' => $text['method']];
    }

    /**
     * The fields several readings of one paper agree on. Each field takes the
     * value found most often, a sure reading counting double - on a tie the
     * surer reading's. A value two or
     * more readings found is surer for it; one a single reading found while
     * the others found something else is marked for the person to check.
     *
     * @param  list<array<string,array{value:mixed,confidence:int}>>  $readings
     * @param  list<float>  $trust  how much each reading's vote counts (1 if not given)
     */
    public static function agree(array $readings, array $trust = []): array
    {
        $keys = array_unique(array_merge(...array_map('array_keys', $readings)));
        $out = [];
        foreach ($keys as $key) {
            $votes = [];
            foreach ($readings as $i => $fields) {
                if (! isset($fields[$key])) {
                    continue;
                }
                $id = json_encode($fields[$key]['value'], JSON_UNESCAPED_UNICODE);
                $votes[$id] ??= ['field' => $fields[$key], 'count' => 0, 'weight' => 0];
                $votes[$id]['count']++;
                // A sure reading (beside its label, or checked) counts double:
                // two passes that only guessed do not outvote one that read it.
                $votes[$id]['weight'] += ($fields[$key]['confidence'] >= self::NEAR ? 2 : 1) * ($trust[$i] ?? 1);
                if ($fields[$key]['confidence'] > $votes[$id]['field']['confidence']) {
                    $votes[$id]['field'] = $fields[$key];
                }
            }
            uasort($votes, fn ($a, $b) => $b['weight'] <=> $a['weight'] ?: $b['field']['confidence'] <=> $a['field']['confidence']);
            $best = reset($votes);
            $field = $best['field'];
            if ($best['count'] >= 2 && $field['confidence'] < Mrz::SURE) {
                $field['confidence'] = min(95, max($field['confidence'], self::LABELLED - 5) + 5);
            } elseif ($best['count'] === 1 && count($votes) > 1) {
                $field['confidence'] = min($field['confidence'], self::PATTERN);
            }
            $out[$key] = $field;
        }

        return $out;
    }

    /**
     * The reading of text already taken off a paper - kept apart from the OCR
     * so the rules can be checked on their own.
     */
    public function readText(string $text, string $mrzText = '', ?string $typeKey = null): array
    {
        $text = $this->normalise($text);
        $mrz = Mrz::find($mrzText !== '' ? $mrzText : $text) ?? ($mrzText !== '' ? Mrz::find($text) : null);
        $kind = self::reads($typeKey) ? $typeKey : $this->classify($text, $mrz);

        $fields = match ($kind) {
            'civilId' => $this->civilId($text, $mrz),
            'passport' => $this->passport($text, $mrz),
            'lawyerCard' => $this->lawyerCard($text),
            'contract' => $this->contract($text),
            'cv' => $this->cv($text),
            default => [],
        };
        $qualification = $kind === 'cv' ? $this->qualification($text) : null;

        return ['typeKey' => $kind ?? 'other', 'fields' => $fields, 'qualification' => $qualification, 'engine' => 'standard'];
    }

    /* ------------------------------------------------------------ which paper */

    /** Which of the five papers this text is, without reading its fields (Smart Add). */
    public function kindOf(string $text, string $mrzText = ''): ?string
    {
        $text = $this->normalise($text);
        $mrz = Mrz::find($mrzText !== '' ? $mrzText : $text) ?? ($mrzText !== '' ? Mrz::find($text) : null);

        return $this->classify($text, $mrz);
    }

    private function classify(string $text, ?array $mrz): ?string
    {
        if ($mrz['format'] ?? null) {
            return $mrz['format'] === 'TD3' ? 'passport' : 'civilId';
        }
        $has = fn (string $pattern) => (bool) preg_match($pattern.'iu', $text);

        // A CV is known by its sections as much as by its title.
        $sections = preg_match_all('/^\s*(?:'.self::CV_HEADINGS.')\s*:?\s*$/imu', $text);

        return match (true) {
            $has('/\b(curriculum vitae|resume|résumé)\b|السيرة الذاتية/') || $sections >= 2 => 'cv',
            $has('/\b(employment (contract|agreement)|contract of employment)\b|عقد عمل/') => 'contract',
            $has('/\b(bar association|lawyers? (register|card)|advocate card)\b|نقابة المحامين|جمعية المحامين|بطاقة محام/')
                || ($has('/\b(lawyer|advocate)\b|محام/') && $has('/\b(registration|card|licen[cs]e|membership)\s*(no|number)/')) => 'lawyerCard',
            $has('/\bpassport\b|جواز سفر/') => 'passport',
            $has('/\b(civil (no|number|id)|resident card|identity card|national id(entity)?( card)?|id card)\b|الرقم المدني|البطاقة الشخصية|بطاقة مقيم|البطاقة القومية|الرقم القومي|بطاقة الهوية|الهوية الوطنية|البطاقة المدنية/') => 'civilId',
            $has('/\b(education|experience|skills)\b/') && $has('/\b(experience)\b/') => 'cv',
            default => null,
        };
    }

    /* ------------------------------------------------------------ the papers */

    private function civilId(string $text, ?array $mrz): array
    {
        $fields = [];
        // OCR garbles the small print of a label ("Civlio No."), so the
        // words may be cut or misread; the number is what must be right.
        $this->put($fields, 'civilId', $this->find($text, self::ID_NUMBER, '(?<!\d)(\d{6,12})(?![\d\/.])'));
        if (! isset($fields['civilId'])) {
            $this->put($fields, 'civilId', $this->loneNumber($text));
        }
        $this->put($fields, 'employeeName', $this->latinName($text, '(?:full\s*)?name|الاسم'));
        $this->put($fields, 'arabicName', $this->arabicName($text));
        $this->put($fields, 'dateOfBirth', $this->dateAt($text, self::BIRTH, 'earliest'));
        $this->put($fields, 'idExpiry', $this->dateAt($text, self::EXPIRY, 'latest'));
        $this->put($fields, 'gender', $this->gender($text), self::KEYWORD);
        $this->put($fields, 'nationality', Nationality::inText($text), self::KEYWORD);
        // Oman's civil ID card (not its resident card) is an Omani's own.
        if (! isset($fields['nationality']) && preg_match('/civil\s*id\s*card|البطاقة المدنية/iu', $text)
            && ! preg_match('/resident|مقيم/iu', $text)) {
            $fields['nationality'] = ['value' => 'Omani', 'confidence' => self::KEYWORD];
        }
        $this->datesByPosition($fields, $text, 'dateOfBirth', 'idExpiry');

        return $this->overlay($fields, $mrz['format'] ?? null ? $mrz['fields'] : []);
    }

    private function passport(string $text, ?array $mrz): array
    {
        $fields = [];
        // A passport number has a letter or two and digits ("K46665555"):
        // never a country code or a word from the next label.
        $this->put($fields, 'passportNumber', $this->find($text, 'passport\s*(?:no\.?|number)|رقم الجواز', '(?<![A-Z0-9])([A-Z]{0,2}\d{6,9})(?![A-Z0-9])'));
        $surname = $this->labelled($text, 'surname|family\s*name', '([A-Za-z][A-Za-z\' -]{1,40})');
        $given = $this->labelled($text, 'given\s*names?|first\s*name', '([A-Za-z][A-Za-z\' -]{1,60})');
        if ($surname && $given) {
            $this->put($fields, 'employeeName', $this->name([
                'value' => $given['value'].' '.$surname['value'],
                'confidence' => min($given['confidence'], $surname['confidence']),
            ]));
        } else {
            $this->put($fields, 'employeeName', $this->latinName($text, 'full\s*name|(?<![a-z])name'));
        }
        $this->put($fields, 'arabicName', $this->arabicName($text));
        $this->put($fields, 'dateOfBirth', $this->dateAt($text, self::BIRTH, 'earliest'));
        $this->put($fields, 'passportExpiry', $this->dateAt($text, self::EXPIRY, 'latest'));
        $this->put($fields, 'gender', $this->gender($text), self::KEYWORD);
        $this->put($fields, 'nationality', Nationality::inText($text), self::KEYWORD);

        // The machine-readable zone is the passport's own record of its
        // numbers and dates. The name is taken as printed where it is: the
        // zone cuts long names short and spells them without their marks.
        $zone = ($mrz['format'] ?? null) === 'TD3' ? $mrz['fields'] : [];
        if (isset($fields['employeeName'])) {
            unset($zone['employeeName']);
        }

        return $this->overlay($fields, $zone);
    }

    private function lawyerCard(string $text): array
    {
        $fields = [];
        // A card number has digits ("LC-3318/20", "1/2026") and is not a date.
        $this->put($fields, 'lawyerCardNo', $this->find($text,
            '(?:card|registration|reg\.?|membership|licen[cs]e|enrol+ment)\s*(?:no\.?|number|#)|رقم القيد|رقم البطاقة|رقم بطاقة المحاماة|رقم الترخيص|رقم العضوية',
            '(?<![A-Z0-9\/-])((?=[A-Z0-9\/-]*\d)[A-Z0-9][A-Z0-9\/-]{2,19})(?![A-Z0-9\/-])',
            fn ($value) => ! self::isDate($value)));
        $this->put($fields, 'employeeName', $this->latinName($text, '(?:lawyer\'?s?\s*)?name'));
        $this->put($fields, 'arabicName', $this->arabicName($text));
        $this->put($fields, 'lawyerCardExpiry', $this->dateAt($text, self::EXPIRY, 'latest'));
        $this->put($fields, 'civilId', $this->labelled($text, 'civil\s*(?:id\s*)?(?:no\.?|number)|الرقم المدني', '(\d{6,10})'));
        if ($grade = $this->courtLevel($text)) {
            $fields['practiceLevel'] = ['value' => $grade, 'confidence' => self::KEYWORD];
            $fields['grade'] = ['value' => $grade, 'confidence' => self::KEYWORD];
            $fields['occupation'] ??= ['value' => $grade === 'Trainee Lawyer' ? 'Trainee Lawyer' : 'Lawyer', 'confidence' => self::KEYWORD];
            $fields['department'] = ['value' => 'Judicial', 'confidence' => self::KEYWORD];
        }

        return $fields;
    }

    private function contract(string $text): array
    {
        $fields = [];
        $this->put($fields, 'employeeName', $this->name($this->labelled($text,
            'employee\s*name|name\s*of\s*(?:the\s*)?employee|second\s*party|the\s*employee',
            '(?:(?:mr|mrs|ms|miss)\.?\s+)?([A-Za-z][A-Za-z\' .-]{3,60})')));
        $this->put($fields, 'civilId', $this->labelled($text, 'civil\s*(?:id\s*)?(?:no\.?|number)|الرقم المدني', '(\d{6,10})'));

        $title = $this->labelled($text, 'position|job\s*title|designation|occupation|employed\s*as(?:\s*an?)?|post', '([A-Za-z][A-Za-z \/&-]{2,60})');
        if ($title && ($match = $this->jobTitle($title['value']))) {
            $fields['occupation'] = ['value' => $match['title'], 'confidence' => self::LABELLED];
            $fields['department'] = ['value' => $match['circle'], 'confidence' => self::KEYWORD];
        }
        $this->put($fields, 'department', $this->circle($this->labelled($text, 'department|circle|division', '([A-Za-z][A-Za-z \/&-]{2,40})')));

        $this->put($fields, 'dateOfJoining', $this->dateAt($text,
            'commencement\s*date|start(?:ing)?\s*date|date\s*of\s*joining|joining\s*date|effective\s*(?:date|from)|commenc(?:e|es|ing)\s*on|starting\s*(?:from|on)|تاريخ المباشرة|تاريخ بدء'));

        $this->put($fields, 'salary', $this->money($text, 'basic\s*(?:monthly\s*)?salary|basic\s*pay|الراتب الأساسي'));
        $this->put($fields, 'housing', $this->money($text, 'housing\s*allowance|accommodation\s*allowance|بدل سكن'));
        $this->put($fields, 'transport', $this->money($text, 'transport(?:ation)?\s*allowance|بدل نقل|بدل مواصلات'));

        $lower = mb_strtolower($text);
        $term = match (true) {
            (bool) preg_match('/\b(indefinite|unlimited|open[- ]ended|unspecified)\b|غير محدد/u', $lower) => 'Indefinite-term',
            (bool) preg_match('/\b(fixed|limited|definite)[- ]term\b|\bfor a (fixed|limited) (term|period)\b|محدد المدة/u', $lower) => 'Fixed-term',
            default => null,
        };
        $this->put($fields, 'contractType', $term, self::KEYWORD);
        $this->put($fields, 'employmentType', match (true) {
            str_contains($lower, 'part-time') || str_contains($lower, 'part time') => 'Part-Time',
            str_contains($lower, 'full-time') || str_contains($lower, 'full time') => 'Full-Time',
            default => null,
        }, self::KEYWORD);
        $this->put($fields, 'noticePeriod', $this->notice($lower), self::KEYWORD);

        return $fields;
    }

    private function cv(string $text): array
    {
        $fields = [];
        $lines = $this->lines($text);

        $named = $this->name($this->labelled($text, 'full\s*name|name', '([A-Za-z][A-Za-z\' .-]{3,60})'));
        if (! $named) {
            // A CV opens with the person's name: the first line that is only a name.
            foreach (array_slice($lines, 0, 6) as $line) {
                if (preg_match('/^[A-Z][A-Za-z\'.-]+(?:\s+[A-Z][A-Za-z\'.-]+){1,4}$/', $line)
                    && ! preg_match('/\b(curriculum|vitae|resume|profile|summary|contact|lawyer|consultant|accountant|officer|partner)\b/i', $line)) {
                    $named = ['value' => $line, 'confidence' => self::PATTERN];
                    break;
                }
            }
        }
        $this->put($fields, 'employeeName', $named);
        // An Arabic CV opens with the name in Arabic.
        $this->put($fields, 'arabicName', $this->arabicName(implode("\n", array_slice($lines, 0, 3))));

        if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $text, $m)) {
            $fields['personalEmail'] = ['value' => mb_strtolower($m[0]), 'confidence' => self::LABELLED];
        }
        if (preg_match('/(?:\+|00)\s?968[\s-]?\d{4}[\s-]?\d{4}|\b[279]\d{3}[\s-]?\d{4}\b|(?:\+|00)\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}/', $text, $m)) {
            // An Omani number without its country code: the form keeps
            // the code in a box of its own (+968 by default).
            $phone = trim(preg_replace('/\s+/', ' ', preg_replace('/[^\d+ ]/', ' ', $m[0])));
            $phone = trim(preg_replace('/^(?:\+|00)\s?968\s?/', '', $phone));
            $fields['phone'] = ['value' => $phone, 'confidence' => self::PATTERN];
        }
        // A CV in two columns runs the next column onto the same line: the
        // address stops at a wide gap or a bullet.
        $this->put($fields, 'address', $this->labelled($text, 'address|location|العنوان|مكان الإقامة', '([^\n*•©|]{5,120}?)(?=\s{2,}|\s*[*•©|]|\s*\R|\s*$)'));
        $this->put($fields, 'dateOfBirth', $this->dateAt($text, self::BIRTH));
        $nationality = $this->labelled($text, 'nationality|الجنسية', '(.{3,40})');
        if ($nationality && ($demonym = Nationality::inText($nationality['value']))) {
            $fields['nationality'] = ['value' => $demonym, 'confidence' => $nationality['confidence']];
        }

        // The job named nearest the top is the one the person holds now: the
        // first line that names one, not the longest title anywhere.
        foreach (array_slice($lines, 0, 15) as $line) {
            if ($match = $this->jobTitle($line)) {
                $fields['occupation'] = ['value' => $match['title'], 'confidence' => self::KEYWORD];
                $fields['department'] = ['value' => $match['circle'], 'confidence' => self::KEYWORD];
                break;
            }
        }
        if (($fields['department']['value'] ?? null) === 'Judicial' && ($grade = $this->courtLevel($text))) {
            $fields['practiceLevel'] = ['value' => $grade, 'confidence' => self::KEYWORD];
            $fields['grade'] = ['value' => $grade, 'confidence' => self::KEYWORD];
        }

        $this->put($fields, 'highestEducation', $this->educationLevel($text), self::KEYWORD);

        $languages = array_values(array_filter(self::LANGUAGES, fn ($language) => preg_match('/\b'.$language.'\b/i', $text)
            || (isset(self::ARABIC_LANGUAGES[$language]) && preg_match('/'.self::ARABIC_LANGUAGES[$language].'/u', $text))));
        if ($languages) {
            $fields['languages'] = ['value' => $languages, 'confidence' => self::KEYWORD];
        }

        $this->put($fields, 'cvSummary', $this->section($text, '(?:professional\s*)?(?:summary|profile)|objective|about\s*me|نبذة مهنية|نبذة عني|الملخص المهني|الملخص'), self::LABELLED);

        return $fields;
    }

    /** The degree on a CV: its level, subject, institution and year, for the CV paragraph. */
    private function qualification(string $text): ?array
    {
        $degree = null;
        foreach ($this->lines($text) as $line) {
            if (preg_match('/\b(ph\.?d|doctor(?:ate)? of|master(?:\'s)?|ll\.?m|mba|bachelor(?:\'s)?|ll\.?b|diploma)\b/i', $line)) {
                $degree = $line;
                break;
            }
        }
        if (! $degree) {
            return null;
        }
        // "Master of Laws in Commercial Law": the subject is what follows "in"
        // where there is one, "of" otherwise.
        $end = '(?:\s*[,(\-–|]|\s+\d|\s+from|$)';
        preg_match('/\bin\s+([A-Z][A-Za-z ]{2,40}?)'.$end.'/', $degree, $subject)
            || preg_match('/\bof\s+([A-Z][A-Za-z ]{2,40}?)'.$end.'/', $degree, $subject);
        preg_match('/\b(19[7-9]\d|20[0-4]\d)\b/', $degree, $year);
        $institution = null;
        foreach ($this->lines($text) as $line) {
            if (preg_match('/\b(university|college|institute|school of law|academy)\b|جامعة|كلية/iu', $line)) {
                $institution = trim(preg_replace('/\b(19[7-9]\d|20[0-4]\d)\b|[|–-]\s*$/', '', $line), " ,|–-\t");
                $year = $year ?: (preg_match('/\b(19[7-9]\d|20[0-4]\d)\b/', $line, $y) ? $y : []);
                break;
            }
        }

        return array_filter([
            'degree' => mb_substr(trim($degree), 0, 160),
            'specialization' => isset($subject[1]) ? trim($subject[1]) : null,
            'institution' => $institution ? mb_substr($institution, 0, 160) : null,
            'year' => $year[1] ?? null,
        ]) ?: null;
    }

    /* ------------------------------------------------------------ finding values */

    /**
     * The value printed beside a label - after it on the same line, or on the
     * line under it.
     *
     * @return array{value:string,confidence:int}|null
     */
    private function labelled(string $text, string $labels, string $value): ?array
    {
        $after = '(?:\s*[:：\-–.]\s*|\s+)';
        foreach ([
            ['/(?:'.$labels.')'.$after.$value.'/iu', self::LABELLED],
            ['/(?:'.$labels.')\s*[:：]?\s*\R\s*'.$value.'/iu', self::LABELLED - 5],
        ] as [$pattern, $confidence]) {
            preg_match_all($pattern, $text, $matches);
            foreach ($matches[1] as $found) {
                if ($this->isValue(trim($found))) {
                    return ['value' => trim($found), 'confidence' => $confidence];
                }
            }
        }

        return null;
    }

    /**
     * A value printed near its label, for cards laid out as a grid: a row of
     * labels with their values in the row below, often with the Arabic label
     * or a line of noise in between. What is left of the label's line and the
     * next lines are searched, and the first match that $accept allows is
     * taken - less surely than a value right beside its label.
     *
     * @param  callable(string):bool|null  $accept
     * @return array{value:string,confidence:int}|null
     */
    private function near(string $text, string $labels, string $value, int $lines = 2, ?callable $accept = null): ?array
    {
        if (! preg_match_all('/(?:'.$labels.')/iu', $text, $found, PREG_OFFSET_CAPTURE)) {
            return null;
        }
        foreach ($found[0] as [$label, $at]) {
            foreach ($this->rowsAfter($text, $at + strlen($label), $lines) as $distance => $line) {
                preg_match_all('/'.$value.'/iu', $line, $values);
                foreach ($values[1] as $candidate) {
                    $candidate = trim($candidate);
                    if ($this->isValue($candidate) && (! $accept || $accept($candidate))) {
                        // Further down, more may have come between: checked by the person.
                        return ['value' => $candidate, 'confidence' => $distance <= 1 ? self::NEAR : self::KEYWORD];
                    }
                }
            }
        }

        return null;
    }

    /**
     * What is left of a line from $offset on, and the $count lines with
     * anything on them after it (OCR puts blank lines between a card's rows).
     *
     * @return list<string>
     */
    private function rowsAfter(string $text, int $offset, int $count): array
    {
        $lines = preg_split('/\R/u', substr($text, $offset));
        $rows = [array_shift($lines)];
        foreach ($lines as $line) {
            if (count($rows) > $count) {
                break;
            }
            if (trim($line) !== '') {
                $rows[] = $line;
            }
        }

        return $rows;
    }

    /** Beside its label where it is, near it where the paper is laid out as a grid. */
    private function find(string $text, string $labels, string $value, ?callable $accept = null): ?array
    {
        $beside = $this->labelled($text, $labels, $value);
        if ($beside && (! $accept || $accept($beside['value']))) {
            return $beside;
        }

        return $this->near($text, $labels, $value, 2, $accept);
    }

    /**
     * Whether what follows a label is its value - not the next label (cards
     * printed in two columns), nor wording such as "the employee named below".
     */
    private function isValue(string $found): bool
    {
        return $found !== ''
            && ! preg_match('/^(?:name|full name|date|birth|sex|gender|nationality|expiry|civil|registration|court|valid|card|passport|surname|given|position|department|address|number|no\b)/i', $found)
            && ! preg_match('/\b(?:named|below|above|hereinafter|referred|mentioned)\b/i', $found);
    }

    /**
     * A date as printed: 12/03/2026, 12/ 03/ 2026, 2026-03-12, 12 March 2026,
     * March 12, 2026. A year is two digits or four, never three (a year OCR
     * cut short is not read as one).
     */
    private const DATE = '(\d{1,2}\s?[\/.\-]\s?\d{1,2}\s?[\/.\-]\s?(?:\d{4}|\d{2})(?!\d)|\d{1,2} \d{1,2} \d{4}(?!\d)|\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}|\d{1,2}[\s\-]+[A-Za-z]{3,9}[\s,\-]+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})';

    /**
     * A date by its label, as YYYY-MM-DD: beside it, under it, or - on a card
     * laid out as a grid - in the rows under the row of labels, where the
     * birth date is the earliest of those and an expiry the latest. A date
     * printed on the line above its label (the label under the value) is
     * taken last.
     *
     * @param  'earliest'|'latest'|null  $pick
     */
    private function dateAt(string $text, string $labels, ?string $pick = null): ?array
    {
        $found = $this->labelled($text, $labels, self::DATE);
        $value = $found ? self::date($found['value']) : null;
        if ($value) {
            return ['value' => $value, 'confidence' => $found['confidence']];
        }

        if ($pick && preg_match_all('/(?:'.$labels.')/iu', $text, $labelsFound, PREG_OFFSET_CAPTURE)) {
            foreach ($labelsFound[0] as [$label, $at]) {
                preg_match_all('/'.self::DATE.'/u', implode("\n", $this->rowsAfter($text, $at + strlen($label), 2)), $dates);
                $dates = array_values(array_filter(array_map([self::class, 'date'], $dates[1])));
                if ($dates) {
                    sort($dates);

                    return ['value' => $pick === 'earliest' ? $dates[0] : end($dates), 'confidence' => self::NEAR];
                }
            }
        }

        if (preg_match('/'.self::DATE.'[^\n\d]{0,12}(?:[ \t]*\R){1,3}[^\n\d]{0,12}(?:'.$labels.')/iu', $text, $m) && ($value = self::date($m[1]))) {
            return ['value' => $value, 'confidence' => self::NEAR];
        }

        return null;
    }

    /**
     * Where a card's labels could not be read: of the dates printed on it,
     * the earliest one at least 15 years back is the birth date and the
     * latest one still to come is the expiry - marked as found by pattern,
     * so the person adding the employee checks them.
     */
    private function datesByPosition(array &$fields, string $text, string $birthKey, string $expiryKey): void
    {
        if (isset($fields[$birthKey], $fields[$expiryKey])) {
            return;
        }
        preg_match_all('/\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}|\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2})\b/', $text, $m);
        $dates = array_values(array_unique(array_filter(array_map([self::class, 'date'], $m[1]))));
        sort($dates);
        $today = date('Y-m-d');
        $adult = date('Y-m-d', strtotime('-15 years'));
        $born = array_values(array_filter($dates, fn ($d) => $d <= $adult));
        $ahead = array_values(array_filter($dates, fn ($d) => $d > $today));
        if (! isset($fields[$birthKey]) && $born) {
            $fields[$birthKey] = ['value' => $born[0], 'confidence' => self::PATTERN];
        }
        if (! isset($fields[$expiryKey]) && $ahead) {
            $fields[$expiryKey] = ['value' => end($ahead), 'confidence' => self::PATTERN];
        }
    }

    /** "12/03/2026", "2026-03-12", "12 March 2026", "March 12, 2026" as 2026-03-12. */
    public static function date(string $raw): ?string
    {
        $raw = preg_replace('/\s*([\/.\-])\s*/', '$1', trim($raw));
        if (preg_match('/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/', $raw, $m)) {
            [$y, $mo, $d] = [(int) $m[1], (int) $m[2], (int) $m[3]];
        } elseif (preg_match('/^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{2,4})$/', $raw, $m)) {
            // Day first, as Oman writes dates.
            [$d, $mo, $y] = [(int) $m[1], (int) $m[2], (int) $m[3]];
            $y = $y < 100 ? 2000 + $y : $y;
        } elseif (($time = strtotime($raw)) !== false) {
            return date('Y-m-d', $time);
        } else {
            return null;
        }

        return checkdate($mo, $d, $y) ? sprintf('%04d-%02d-%02d', $y, $mo, $d) : null;
    }

    /** Whether a value is a whole date (day, month and year), not a number such as 1/2026. */
    private static function isDate(string $value): bool
    {
        return (bool) preg_match('/^'.self::DATE.'$/', trim($value)) && self::date($value) !== null;
    }

    /** An amount beside its label, as rials with three decimals. */
    private function money(string $text, string $labels): ?array
    {
        $found = $this->labelled($text, $labels, '(?:(?:OMR|RO|R\.O\.?|ر\.ع\.?)\s*)?([\d,]+(?:\.\d{1,3})?)');
        if (! $found) {
            return null;
        }
        $amount = (float) str_replace(',', '', $found['value']);

        return $amount > 0 ? ['value' => number_format($amount, 3, '.', ''), 'confidence' => $found['confidence']] : null;
    }

    private function notice(string $lower): ?string
    {
        $words = ['one' => 1, 'two' => 2, 'three' => 3, 'four' => 4];
        if (preg_match('/(\d+|one|two|three|four)\s*(?:\(\d+\)\s*)?months?\'?\s*(?:prior\s*)?(?:written\s*)?notice|notice\s*period\s*(?:of|:)?\s*(\d+|one|two|three|four)\s*(?:\(\d+\)\s*)?months?/', $lower, $m)) {
            $n = $m[1] !== '' ? $m[1] : $m[2];
            $months = $words[$n] ?? (int) $n;

            return $months >= 1 && $months <= 4 ? $months.' Month'.($months > 1 ? 's' : '') : null;
        }

        return null;
    }

    /** The court level a lawyer is admitted to, as the form names it. */
    private function courtLevel(string $text): ?string
    {
        $lower = mb_strtolower($text);

        return match (true) {
            (bool) preg_match('/non[- ]?practi[cs]ing|غير المشتغلين/u', $lower) => 'Non-Practicing Lawyer',
            // A card prints the grade alone - "Higher (Supreme)", "عليا".
            (bool) preg_match('/supreme|المحكمة العليا|(?<!\p{L})(?:ال)?عليا(?!\p{L})/u', $lower) => 'Supreme Court Lawyer',
            (bool) preg_match('/appeal|appellate|استئناف/u', $lower) => 'Appeal Court Lawyer',
            (bool) preg_match('/primary\s*court|first\s*instance|ابتدائي/u', $lower) => 'Primary Court Lawyer',
            (bool) preg_match('/trainee|under\s*training|متدرب|تحت التمرين/u', $lower) => 'Trainee Lawyer',
            default => null,
        };
    }

    private function educationLevel(string $text): ?string
    {
        return match (true) {
            (bool) preg_match('/\bph\.?d\b|\bdoctorate\b|\bdoctor of\b|دكتوراه/iu', $text) => 'Doctorate (PhD)',
            (bool) preg_match('/\bmaster\'?s?\b|\bll\.?m\b|\bmba\b|ماجستير/iu', $text) => "Master's Degree",
            (bool) preg_match('/\bbachelor\'?s?\b|\bll\.?b\b|\bb\.?sc\b|\bb\.?a\b|بكالوريوس|ليسانس/iu', $text) => "Bachelor's Degree",
            (bool) preg_match('/\bdiploma\b|دبلوم/iu', $text) => 'Diploma',
            (bool) preg_match('/\bsecondary\b|\bhigh school\b|الثانوية/iu', $text) => 'Secondary School',
            default => null,
        };
    }

    /** A job title the form offers, found in the text, with its circle - the longest title first. */
    private function jobTitle(string $text): ?array
    {
        $all = [];
        foreach (self::JOB_TITLES as $circle => $titles) {
            foreach ($titles as $title) {
                $all[$title] = $circle;
            }
        }
        uksort($all, fn ($a, $b) => strlen($b) - strlen($a));
        foreach ($all as $title => $circle) {
            if (preg_match('/\b'.preg_quote($title, '/').'\b/i', $text)) {
                return ['title' => $title, 'circle' => $circle];
            }
        }
        foreach (self::TITLE_ALIASES as $pattern => $title) {
            if (preg_match('/'.$pattern.'/iu', $text)) {
                return ['title' => $title, 'circle' => $all[$title]];
            }
        }

        return null;
    }

    private function circle(?array $found): ?array
    {
        if (! $found) {
            return null;
        }
        $value = mb_strtolower($found['value']);
        $circle = match (true) {
            str_contains($value, 'judicial') || str_contains($value, 'legal') => 'Judicial',
            str_contains($value, 'admin') || str_contains($value, 'human') => 'Administrative',
            str_contains($value, 'financ') || str_contains($value, 'account') => 'Financial / Accounting',
            default => null,
        };

        return $circle ? ['value' => $circle, 'confidence' => $found['confidence']] : null;
    }

    /** A name in Latin letters by its label - beside it, or in the rows under it. */
    private function latinName(string $text, string $labels): ?array
    {
        $found = $this->find($text, $labels, '([A-Za-z][A-Za-z\' .-]{3,80})', fn ($value) => $this->name(['value' => $value, 'confidence' => 0]) !== null);

        return $this->name($found);
    }

    /**
     * An ID number with no label to vouch for it: a number of 6 to 12 digits
     * standing on its own - not part of a date, an amount or a phone number.
     */
    private function loneNumber(string $text): ?array
    {
        preg_match_all('/(?<![\d\/.,+\-])\b(\d{6,12})\b(?![\d\/.,\-])/u', $text, $m);
        foreach ($m[1] as $number) {
            // An Omani mobile or landline is 8 digits starting 2, 7 or 9 - not an ID.
            if (! preg_match('/^[279]\d{7}$/', $number) || ! preg_match('/(?:tel|phone|mobile|gsm|هاتف|جوال)[^\n]{0,20}'.$number.'/iu', $text)) {
                return ['value' => $number, 'confidence' => self::PATTERN];
            }
        }

        return null;
    }

    /** A Latin name as the form keeps it: words in title case, no stray marks. */
    private function name(?array $found): ?array
    {
        if (! $found) {
            return null;
        }
        $words = preg_split('/\s+/', trim(preg_replace('/[^A-Za-z\' -]/', ' ', $found['value'])));
        $words = array_values(array_filter($words, fn ($w) => strlen($w) > 1 || $w === 'A'));
        // Two letters at either end of a name are OCR crumbs ("... Mohammed Ie"),
        // unless they are part of a name ("Al", "El", "Bu").
        $crumb = fn ($w) => strlen($w) <= 2 && ! in_array(strtolower($w), ['al', 'el', 'bu', 'bn'], true);
        while ($words && $crumb(end($words))) {
            array_pop($words);
        }
        while ($words && $crumb($words[0])) {
            array_shift($words);
        }
        if (count($words) < 2 || count($words) > 7) {
            return null;
        }

        return ['value' => ucwords(strtolower(implode(' ', $words))), 'confidence' => $found['confidence']];
    }

    /** The name in Arabic letters: beside its label, or the first line that is a name in Arabic. */
    private function arabicName(string $text): ?array
    {
        // The words of a card's own labels and headings: a run of them is not a name.
        $notName = '/(?<!\p{L})(?:سلطنة|عمان|عُمان|البطاقة|الشخصية|شرطة|وزارة|الداخلية|جمعية|المحامين|بطاقة|جمهورية|المملكة|رقم|تاريخ|الجنس|الجنسية|الدولة|نوع|مكان|الجواز|جواز|سفر|الميلاد|الانتهاء|الإنتهاء|انتهاء|الإصدار|الاسم|الإسم|اسم|درجة|التقاضي|القومية|القومي|المدني|صمم|لأغراض|تجربة|تجرية|نموذج|صالح|المحامي|المحاماة|الهاتف|البريد|العنوان|السيرة|الذاتية|نبذة|مهنية|الخبرة|المؤهلات)(?!\p{L})/u';
        $clean = fn (string $run) => trim(implode(' ', array_filter(
            preg_split('/\s+/u', trim($run)),
            // OCR leaves single letters of a stamp or an icon beside a name.
            fn ($word) => mb_strlen($word) > 1
        )));

        $label = '(?:الإسم|الاسم|اسم)(?:[ \t]*(?:الكامل|المحامي|الموظف))?';
        $arabic = '([\x{0621}-\x{064A} ]{6,80})';
        foreach ([
            // After its label, on the same line or a line or two under it.
            '/'.$label.'[ \t]*[:：]?(?:[ \t]*\R){0,3}[ \t]*'.$arabic.'/u',
            // Before it on the same line: OCR gives a right-to-left row the other way round.
            '/'.$arabic.'[ \t]*[:：]?[ \t]*'.$label.'[ \t]*$/mu',
        ] as $pattern) {
            if (preg_match($pattern, $text, $m)) {
                $name = $clean($m[1]);
                if (count(explode(' ', $name)) >= 2 && ! preg_match($notName, $name)) {
                    return ['value' => $name, 'confidence' => self::LABELLED];
                }
            }
        }
        foreach ($this->lines($text) as $line) {
            preg_match_all('/[\x{0621}-\x{064A}][\x{0621}-\x{064A}\x{064B}-\x{0652} ]+/u', $line, $runs);
            foreach ($runs[0] as $run) {
                $name = $clean($run);
                // A name found by its look alone has at least two real words
                // (OCR noise comes out as two- and three-letter scraps).
                $words = array_filter(explode(' ', $name), fn ($word) => mb_strlen($word) >= 3);
                if (count($words) >= 2 && mb_strlen($name) >= 8 && ! preg_match($notName, $name)) {
                    return ['value' => $name, 'confidence' => self::PATTERN];
                }
            }
        }

        return null;
    }

    private function gender(string $text): ?string
    {
        return match (true) {
            (bool) preg_match('/\bfemale\b|أنثى|انثى/iu', $text) => 'Female',
            (bool) preg_match('/\bmale\b|ذكر/iu', $text) => 'Male',
            (bool) preg_match('/\b(?:sex|gender)\s*[:\/]?\s*F\b/i', $text) => 'Female',
            (bool) preg_match('/\b(?:sex|gender)\s*[:\/]?\s*M\b/i', $text) => 'Male',
            default => null,
        };
    }

    /** The paragraph under a heading, up to the next heading. */
    private function section(string $text, string $headings): ?array
    {
        $lines = $this->lines($text);
        foreach ($lines as $i => $line) {
            if (preg_match('/^(?:'.$headings.')\s*:?$/iu', $line)) {
                $body = [];
                foreach (array_slice($lines, $i + 1) as $next) {
                    // The next heading: a short line, all capitals, ending in a
                    // colon, or one of a CV's own headings (in Arabic too).
                    if (mb_strlen($next) < 40 && (preg_match('/^[A-Z &\/]+$/', $next) || str_ends_with($next, ':')
                        || preg_match('/^(?:'.self::CV_HEADINGS.')\s*:?$/iu', $next))) {
                        break;
                    }
                    $body[] = $next;
                }
                $paragraph = trim(implode(' ', $body));

                return $paragraph !== '' ? ['value' => mb_substr($paragraph, 0, 1000), 'confidence' => self::LABELLED] : null;
            }
        }

        return null;
    }

    /* ------------------------------------------------------------ bookkeeping */

    /**
     * Arabic-Indic digits as Latin ones; tidy spacing; lines kept.
     *
     * OCR and PDF text of bilingual papers carry invisible direction marks
     * between a label and its value, and PDFs often hold Arabic as its
     * printed letter shapes (presentation forms) with stretching strokes:
     * all of that is put back to plain letters, so the labels match.
     */
    private function normalise(string $text): string
    {
        $text = preg_replace('/[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{061C}\x{0640}]/u', '', $text) ?? $text;
        if (class_exists(\Normalizer::class) && preg_match('/[\x{FB50}-\x{FDFF}\x{FE70}-\x{FEFF}]/u', $text)) {
            $text = \Normalizer::normalize($text, \Normalizer::FORM_KC) ?: $text;
        }
        // Text taken off some PDFs writes the lam-alef ligature backwards, so
        // a word opens "اإل" for "الإ" - which no Arabic word does. Where that
        // is seen, the openings are put right.
        if (preg_match('/(?<!\p{L})ا[إأآا]ل/u', $text)) {
            $text = preg_replace('/(?<!\p{L})ا([إأآا])ل/u', 'ال$1', $text);
        }
        $text = strtr($text, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']);

        return preg_replace('/[ \t\x{00A0}]+/u', ' ', $text);
    }

    /** @return list<string> the non-empty lines, trimmed */
    private function lines(string $text): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/\R/u', $text)), fn ($line) => $line !== ''));
    }

    private function put(array &$fields, string $key, array|string|null $found, int $confidence = self::LABELLED): void
    {
        if ($found === null || $found === '' || $found === []) {
            return;
        }
        $fields[$key] = is_array($found) ? $found : ['value' => $found, 'confidence' => $confidence];
    }

    /** The MRZ's values over the printed ones where the MRZ is the surer. */
    private function overlay(array $fields, array $mrz): array
    {
        foreach ($mrz as $key => $read) {
            if (! isset($fields[$key]) || $read['confidence'] >= $fields[$key]['confidence']) {
                $fields[$key] = $read;
            }
        }

        return $fields;
    }
}

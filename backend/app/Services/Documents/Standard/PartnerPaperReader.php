<?php

namespace App\Services\Documents\Standard;

use Illuminate\Http\UploadedFile;

/**
 * Reads a business partner's papers without AI into Add Business Partner's
 * step 2, the way Add New Client's papers are read:
 *
 *   Commercial Registration       the CR number, the partner's name, its TIN,
 *                                 e-mail and phone, and the CR's expiry
 *                                 (read by ClientPaperReader)
 *   Tax Registration Certificate  the TIN and its expiry
 *   VAT Certificate               the VAT number and its expiry
 *   Bank Account Confirmation     the bank, account number, IBAN, SWIFT/BIC
 *                                 and the account holder's name
 *
 * The other papers are kept on file and not read. Each value comes with how
 * sure the reading is.
 */
final class PartnerPaperReader
{
    private const LABELLED = 90;

    private const KEYWORD = 75;

    /** The papers read here, by the document type they are filed under. */
    public const READS = ['Commercial Registration', 'Tax Registration Certificate', 'VAT Certificate', 'Bank Account Confirmation'];

    /** Banks as the papers name them, and as the form lists them. */
    private const BANKS = [
        'bank\s*muscat|بنك مسقط' => 'Bank Muscat',
        'national\s*bank\s*of\s*oman|\bnbo\b|البنك الوطني العماني' => 'National Bank of Oman',
        'bank\s*dhofar|بنك ظفار' => 'Bank Dhofar',
        'oman\s*arab\s*bank|البنك العربي العماني' => 'Oman Arab Bank',
        'sohar\s*international|صحار الدولي' => 'Sohar International',
        'ahli\s*bank|البنك الأهلي' => 'Ahli Bank',
        'bank\s*nizwa|بنك نزوى' => 'Bank Nizwa',
        'alizz\s*islamic|العز الإسلامي' => 'Alizz Islamic Bank',
    ];

    public function __construct(private TextExtractor $extractor, private ClientPaperReader $client) {}

    /** @throws OcrUnavailable */
    public function read(UploadedFile $file, ?string $type = null): array
    {
        $text = $this->extractor->extract($file);

        return [...$this->readText($text['text'], $type), 'method' => $text['method']];
    }

    /** @return array{type:?string,fields:array<string,array{value:mixed,confidence:int}>,expiry:?string,engine:string} */
    public function readText(string $text, ?string $type = null): array
    {
        $plain = $this->normalise($text);
        $type = in_array($type, self::READS, true) ? $type : $this->classify($plain);

        $fields = match ($type) {
            'Commercial Registration' => $this->commercialRegistration($text),
            'Tax Registration Certificate' => $this->taxCertificate($plain),
            'VAT Certificate' => $this->vatCertificate($plain),
            'Bank Account Confirmation' => $this->bankLetter($plain),
            default => [],
        };
        $expiry = $fields['expiry']['value'] ?? null;
        unset($fields['expiry']);

        return ['type' => $type, 'fields' => $fields, 'expiry' => $expiry, 'engine' => 'standard'];
    }

    private function classify(string $text): ?string
    {
        return match (true) {
            $this->client->kindOf($text) === 'cr' => 'Commercial Registration',
            (bool) preg_match('/\bvat\b.{0,40}certificate|value\s*added\s*tax|ضريبة القيمة المضافة/iu', $text) => 'VAT Certificate',
            (bool) preg_match('/tax\s*(?:registration|card)|tax\s*identification|البطاقة الضريبية/iu', $text) => 'Tax Registration Certificate',
            (bool) preg_match('/\biban\b|account\s*confirmation|to\s*whom\s*it\s*may\s*concern.{0,200}account/isu', $text) => 'Bank Account Confirmation',
            default => null,
        };
    }

    /* ------------------------------------------------------------ the papers */

    private function commercialRegistration(string $text): array
    {
        $read = $this->client->readText($text, '', 'cr')['fields'];
        $map = ['referenceNo' => 'commercialRegistration', 'nameEn' => 'name', 'tin' => 'taxIdentificationNumber', 'referenceExpiry' => 'expiry'];
        $fields = [];
        foreach ($map as $from => $to) {
            if (isset($read[$from])) {
                $fields[$to] = $read[$from];
            }
        }
        if (! isset($fields['name']) && isset($read['nameAr'])) {
            $fields['name'] = $read['nameAr'];
        }
        if (isset($read['emails']['value'][0])) {
            $fields['email'] = ['value' => $read['emails']['value'][0], 'confidence' => $read['emails']['confidence']];
        }
        if (isset($read['phones']['value'][0])) {
            $fields['phone'] = ['value' => $read['phones']['value'][0], 'confidence' => $read['phones']['confidence']];
        }

        return $fields;
    }

    private function taxCertificate(string $text): array
    {
        $fields = [];
        $this->put($fields, 'taxIdentificationNumber', $this->match($text, '/(?:tax\s*(?:identification|registration|card)\s*(?:no\.?|number)?|tin|الرقم الضريبي)\s*[:\-]?\s*([A-Z]{0,3}\d{5,15})/iu'));
        $this->putExpiry($fields, $text);

        return $fields;
    }

    private function vatCertificate(string $text): array
    {
        $fields = [];
        $this->put($fields, 'vatNumber', $this->match($text, '/(?:vat\s*(?:registration\s*)?(?:no\.?|number)|vatin|tax\s*registration\s*number|رقم التسجيل الضريبي)\s*[:\-]?\s*(OM\d{8,12})/iu')
            ?? $this->match($text, '/\b(OM\d{10})\b/u'), preg_match('/vat\s*(?:registration\s*)?(?:no\.?|number)/iu', $text) ? self::LABELLED : self::KEYWORD);
        $this->putExpiry($fields, $text);

        return $fields;
    }

    private function bankLetter(string $text): array
    {
        $fields = [];
        if (preg_match('/\b(OM\d{2}(?:\s?[A-Z0-9]{4}){3,5}(?:\s?[A-Z0-9]{1,4})?)\b/u', $text, $m)) {
            $fields['iban'] = ['value' => trim(preg_replace('/\s+/', ' ', $m[1])), 'confidence' => self::LABELLED];
        }
        $this->put($fields, 'accountNumber', $this->match($text, '/(?:account\s*(?:no\.?|number)|a\/c\s*(?:no\.?)?|رقم الحساب)\s*[:\-]?\s*(\d[\d \-]{5,24}\d)/iu'));
        $this->put($fields, 'swift', $this->match($text, '/(?i:swift(?:\s*\/\s*bic)?|bic)\s*(?:code)?\s*[:\-]?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/u'));
        $this->put($fields, 'accountHolderName', $this->match($text, '/(?:account\s*(?:holder|name)|beneficiary(?:\s*name)?)\s*[:\-]?\s*([A-Za-z][A-Za-z0-9 &().,\'\/-]{2,120}?)\s*(?:\n|$)/iu'));
        foreach (self::BANKS as $pattern => $bank) {
            if (preg_match('/'.$pattern.'/iu', $text)) {
                $fields['bank'] = ['value' => $bank, 'confidence' => self::KEYWORD];
                break;
            }
        }

        return $fields;
    }

    /* ------------------------------------------------------------ bookkeeping */

    private function putExpiry(array &$fields, string $text): void
    {
        $raw = $this->match($text, '/(?:expiry\s*date|valid\s*(?:until|till)|date\s*of\s*expiry|تاريخ الانتهاء)\s*[:\-]?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}-\d{2}-\d{2})/iu');
        if ($raw === null) {
            return;
        }
        if ($date = StandardPaperReader::date($raw)) {
            $fields['expiry'] = ['value' => $date, 'confidence' => self::LABELLED];
        }
    }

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

    private function normalise(string $text): string
    {
        $text = strtr($text, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']);
        $text = preg_replace('/[ \t\x{00A0}]+/u', ' ', $text) ?? $text;

        return implode("\n", array_values(array_filter(array_map('trim', preg_split('/\R/u', $text)), fn ($line) => $line !== '')));
    }
}

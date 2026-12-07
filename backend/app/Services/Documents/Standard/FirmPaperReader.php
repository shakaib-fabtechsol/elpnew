<?php

namespace App\Services\Documents\Standard;

use Illuminate\Http\UploadedFile;

/**
 * Reads the firm's own papers without AI into the Firm Profile's Company
 * Information fields, as the client papers are read (ClientPaperReader):
 *
 *   cr        Commercial Registration: the CR number and expiry, the names
 *             in English and Arabic, the e-mail, the phone, the tax number
 *   moj       Ministry of Justice licence: its number and expiry
 *   chamber   Chamber of Commerce certificate: its number and expiry
 *   tax       Tax registration certificate: the tax number and expiry
 *   vat       VAT registration certificate: the VAT number and expiry
 *
 * Each value comes with how sure the reading is, so the form marks the
 * unsure ones for review. Nothing is saved here.
 */
final class FirmPaperReader
{
    private const LABELLED = 90;

    public const TYPES = ['cr', 'moj', 'chamber', 'tax', 'vat'];

    private const DATE = '(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}-\d{2}-\d{2})';

    private const EXPIRY = '(?:expiry\s*date|date\s*of\s*expiry|valid\s*(?:until|till)|expires?(?:\s*on)?|تاريخ\s*ال[إا]نتهاء|صالحة?\s*حتى)';

    public function __construct(private TextExtractor $extractor, private ClientPaperReader $clientPapers) {}

    /** @throws OcrUnavailable */
    public function read(UploadedFile $file, ?string $typeKey = null): array
    {
        $text = $this->extractor->extract($file);

        return [...$this->readText($text['text'], $typeKey), 'method' => $text['method']];
    }

    public function readText(string $text, ?string $typeKey = null): array
    {
        $kind = in_array($typeKey, self::TYPES, true) ? $typeKey : $this->classify($text);

        $fields = match ($kind) {
            'cr' => $this->commercialRegistration($text),
            'moj' => $this->numbered($text, 'mojLicenseNo', 'mojLicenseExpiry', '(?:licen[cs]e\s*(?:no\.?|number)|رقم\s*الترخيص)', '([A-Z]{0,4}[\-\/]?\d[\dA-Z\-\/]{2,30})'),
            'chamber' => $this->numbered($text, 'chamberNo', 'chamberExpiry', '(?:membership\s*(?:no\.?|number)|chamber\s*(?:of\s*commerce\s*)?(?:no\.?|number)|رقم\s*العضوية)', '([A-Z]{0,4}[\-\/]?\d[\dA-Z\-\/]{2,30})'),
            'tax' => $this->numbered($text, 'taxRegistrationNo', 'taxExpiry', '(?:tax\s*(?:registration|identification|card)\s*(?:no\.?|number)|tin|الرقم\s*الضريبي)', '([A-Z]{0,4}[\-\/]?\d[\dA-Z\-\/]{2,30})'),
            'vat' => $this->numbered($text, 'vatRegistrationNo', 'vatExpiry', '(?:vat\s*(?:registration\s*)?(?:no\.?|number)|vatin|رقم\s*التسجيل\s*الضريبي)', '([A-Z]{0,4}[\-\/]?\d[\dA-Z\-\/]{2,30})'),
            default => [],
        };

        return ['typeKey' => $kind ?? 'other', 'fields' => $fields, 'engine' => 'standard'];
    }

    private function classify(string $text): ?string
    {
        return match (true) {
            (bool) preg_match('/value\s*added\s*tax|\bvat\b|ضريبة\s*القيمة\s*المضافة/iu', $text) => 'vat',
            (bool) preg_match('/chamber\s*of\s*commerce|غرفة\s*تجارة/iu', $text) => 'chamber',
            (bool) preg_match('/ministry\s*of\s*justice|وزارة\s*العدل/iu', $text) => 'moj',
            (bool) preg_match('/tax\s*(?:registration|card|identification)|الضريبي/iu', $text) => 'tax',
            $this->clientPapers->kindOf($text) === 'cr' => 'cr',
            default => null,
        };
    }

    /** A CR is read as a client's is, under the firm's field names. */
    private function commercialRegistration(string $text): array
    {
        $read = $this->clientPapers->readText($text, '', 'cr')['fields'];
        $map = ['referenceNo' => 'crNumber', 'referenceExpiry' => 'crExpiry', 'nameEn' => 'nameEn', 'nameAr' => 'nameAr', 'tin' => 'taxRegistrationNo'];
        $fields = [];
        foreach ($map as $from => $to) {
            if (isset($read[$from])) {
                $fields[$to] = $read[$from];
            }
        }
        // One main e-mail and phone: the first the paper gives.
        foreach (['emails' => 'mainEmail', 'phones' => 'mainPhone'] as $from => $to) {
            if (! empty($read[$from]['value'][0])) {
                $fields[$to] = ['value' => $read[$from]['value'][0], 'confidence' => $read[$from]['confidence']];
            }
        }

        return $fields;
    }

    /** A certificate's number beside its label, and its expiry date. */
    private function numbered(string $text, string $numberKey, string $expiryKey, string $label, string $value): array
    {
        $fields = [];
        if (preg_match('/'.$label.'\s*[:\-]?\s*'.$value.'/iu', $text, $m)) {
            $fields[$numberKey] = ['value' => trim($m[1]), 'confidence' => self::LABELLED];
        }
        if (preg_match('/'.self::EXPIRY.'\s*[:\-]?\s*'.self::DATE.'/iu', $text, $m) && ($date = StandardPaperReader::date($m[1]))) {
            $fields[$expiryKey] = ['value' => $date, 'confidence' => self::LABELLED];
        }

        return $fields;
    }
}

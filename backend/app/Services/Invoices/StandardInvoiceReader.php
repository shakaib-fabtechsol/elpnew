<?php

namespace App\Services\Invoices;

use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Documents\Standard\StandardPaperReader;
use App\Services\Documents\Standard\TextExtractor;
use Illuminate\Http\UploadedFile;

/**
 * Reads an invoice without AI, in English or Arabic: the text is taken off
 * the file (PDF text or OCR, see TextExtractor) and each value is found by
 * the label printed beside it - the invoice number, its date, who issued it
 * and their VAT number, the amount before VAT, the VAT and the total - with
 * the lines of the invoice where they can be told apart.
 *
 * A paper without an invoice number and an amount is not taken for an
 * invoice: readText() answers null. Totals that OCR lost are worked out from
 * the others (total = amount before VAT + VAT), and marked less sure.
 */
final class StandardInvoiceReader
{
    private const LABELLED = 90;

    private const WORKED_OUT = 70;

    /** An amount: 126.000, 1,250.500, 45 */
    private const MONEY = '(\d{1,3}(?:,\d{3})+(?:\.\d{1,3})?|\d+(?:\.\d{1,3})?)';

    private const INVOICE_NO = 'invoice\s*(?:no\.?|number|#)|inv\.?\s*(?:no\.?|#)|bill\s*(?:no\.?|number)|receipt\s*(?:no\.?|number)|رقم\s*ال?ف\S{2,5}ورة|رقم\s*ال?ف\S{3,5}|رقم الإيصال';

    private const INVOICE_DATE = 'invoice\s*date|date\s*of\s*invoice|bill\s*date|(?<![a-z])date|تاريخ\s*ال?ف\S{2,5}ورة|تاريخ\s*ال?ف\S{3,5}|التاريخ';

    private const SUPPLIER = 'supplier(?:\s*name)?|vendor(?:\s*name)?|issued\s*by|seller|company\s*name|اسم\s*الكراج(?:\s*\/\s*الورشة)?|اسم\s*الورشة|اسم\s*المورد|اسم\s*الشركة|اسم\s*المؤسسة|المورد|البائع';

    private const VAT_NO = 'vat\s*(?:reg(?:istration)?\.?\s*)?(?:no\.?|number|#)|tax\s*(?:id|no\.?|number|reg\S*)|trn|vatin|الرقم\s*الضريبي|رقم\s*التسجيل\s*الضريبي';

    private const SUBTOTAL = 'sub\s*-?\s*tota\w*|total\s*(?:before|excl\S*|excluding)\s*(?:vat|tax)|amount\s*(?:before|excl\S*|excluding)\s*(?:vat|tax)|net\s*amount|الإجمالي\s*قبل|المجموع\s*قبل|المبلغ\s*قبل|المجموع\s*الفرعي';

    private const VAT = '(?<![a-z])vat(?!\s*(?:no|number|reg|#))|value\s*added\s*tax|(?<![a-z])tax(?!\s*(?:id|no|number|reg))|ضريبة\s*القيمة\s*المضافة|(?<!\p{L})الضريبة(?!\s*الرقم)';

    private const TOTAL = 'total\s*due|grand\s*total|total\s*amount|amount\s*due|amount\s*payable|net\s*total|invoice\s*total|(?<![a-z])total(?!\s*(?:before|excl))|الإجمالي\s*المستحق|المبلغ\s*المستحق|الإجمالي\s*الكلي|المجموع\s*الكلي|الإجمالي\s*النهائي|المجموع\s*المستحق';

    /** Words a company's name is known by. */
    private const COMPANY = '\b(?:llc|l\.l\.c|saog|saoc|co\.?|company|est\.?|establishment|trading|services|center|centre|hospital|clinic|pharmacy|garage|workshop|hotel|airways?|air|motors?|electricity|water|telecom)\b|ورشة|شركة|مؤسسة|مستشفى|مستوصف|صيدلية|مركز|كراج|فندق|مجمع';

    /** Arabic month names by their first letters, so OCR's misreadings still count. */
    private const ARABIC_MONTHS = ['ينا' => 1, 'فبر' => 2, 'مار' => 3, 'أبر' => 4, 'ابر' => 4, 'إبر' => 4, 'ماي' => 5, 'يون' => 6, 'يول' => 7, 'أغس' => 8, 'اغس' => 8, 'سبت' => 9, 'أكت' => 10, 'اكت' => 10, 'نوف' => 11, 'ديس' => 12];

    public function __construct(private TextExtractor $extractor) {}

    /**
     * @return array<string,mixed>|null the invoice as InvoiceReader gives it, or null when the file is not an invoice
     *
     * @throws OcrUnavailable
     */
    public function read(UploadedFile $file): ?array
    {
        $text = $this->extractor->extract($file);
        $invoice = $this->readText($text['text']);

        return $invoice ? [...$invoice, 'fileName' => $file->getClientOriginalName()] : null;
    }

    /** @return array<string,mixed>|null */
    public function readText(string $text): ?array
    {
        $text = $this->normalise($text);
        $lines = array_values(array_filter(array_map('trim', preg_split('/\R/u', $text)), fn ($line) => $line !== ''));
        $confidence = [];

        $number = $this->value($text, self::INVOICE_NO, '((?=[A-Z0-9\/\-]*\d)[A-Z0-9][A-Z0-9\/\-]{2,30})');
        $subtotal = $this->amount($lines, self::SUBTOTAL);
        $vat = $this->amount($lines, self::VAT);
        $total = $this->amount($lines, self::TOTAL, exclude: self::SUBTOTAL);
        $items = $this->items($lines);

        // An amount OCR could not read (a large printed total) from the others.
        if ($total === null && $subtotal !== null) {
            $total = round($subtotal + ($vat ?? 0), 3);
            $confidence['total'] = self::WORKED_OUT;
        }
        if ($subtotal === null && $items) {
            $subtotal = round(array_sum(array_map(fn ($item) => $item['amount'] * $item['quantity'], $items)), 3);
            $confidence['subtotal'] = self::WORKED_OUT;
        }
        if ($total === null && $subtotal !== null) {
            $total = round($subtotal + ($vat ?? 0), 3);
            $confidence['total'] = self::WORKED_OUT;
        }
        if ($subtotal === null && $total !== null) {
            $subtotal = round($total - ($vat ?? 0), 3);
            $confidence['subtotal'] = self::WORKED_OUT;
        }
        if ($vat === null && $subtotal !== null && $total !== null) {
            $vat = max(0, round($total - $subtotal, 3));
        }

        if (! $number || ! $total) {
            return null;
        }

        $title = $this->title($lines);
        $supplier = $this->supplier($text, $lines, $number);
        if (! $items) {
            // A bill with no lines to tell apart is one line: what it is for.
            $items = [['name' => $this->purpose($text) ?? $title ?? 'Invoice '.$number, 'quantity' => 1, 'amount' => (float) $subtotal]];
        }

        $vatNo = $this->value($text, self::VAT_NO, '([A-Z0-9]{8,20})');
        if ($vatNo && preg_match('/^0[1I](\d{10})$/', $vatNo, $m)) {
            // An Omani VAT number starts OM; OCR reads the letters as 01.
            $vatNo = 'OM'.$m[1];
        }

        return [
            'title' => $title,
            'invoiceNo' => $number,
            'invoiceDate' => $this->date($text) ?? '',
            'supplierName' => $supplier ?? '',
            'supplierVat' => $vatNo,
            'supplierCr' => $this->value($text, 'c\.?r\.?\s*(?:no\.?|number)|commercial\s*reg\S*\s*(?:no\.?|number)?|رقم\s*السجل\s*التجاري|السجل\s*التجاري', '(\d{5,10})'),
            'supplierPhone' => null,
            'supplierCategory' => null,
            // What it was for: as labelled, else what it bills for.
            'purpose' => $this->purpose($text)
                ?? (count($items) > 1 || ($items[0]['name'] ?? '') !== $title ? mb_substr(implode(', ', array_column(array_slice($items, 0, 3), 'name')), 0, 255) : $title),
            'items' => $items,
            'subtotal' => (float) $subtotal,
            'vat' => (float) ($vat ?? 0),
            'total' => (float) $total,
            'confidence' => [
                'invoiceNo' => self::LABELLED,
                'date' => self::LABELLED,
                'supplier' => $supplier ? self::LABELLED : 0,
                'purpose' => self::WORKED_OUT,
                ...$confidence,
            ],
            'engine' => 'standard',
        ];
    }

    /* ------------------------------------------------------------ the values */

    /** The value printed after a label on its line. */
    private function value(string $text, string $labels, string $value): ?string
    {
        if (preg_match_all('/(?:'.$labels.')\s*[:：#.\-]?\s*'.$value.'/iu', $text, $m)) {
            return trim($m[1][0]);
        }

        return null;
    }

    /**
     * The amount on the line of a label - the last one on it, so a rate
     * printed before it ("VAT 5%  6.000") is not taken for the amount.
     */
    private function amount(array $lines, string $labels, ?string $exclude = null): ?float
    {
        foreach ($lines as $line) {
            if (! preg_match('/'.$labels.'/iu', $line) || ($exclude && preg_match('/'.$exclude.'/iu', $line))) {
                continue;
            }
            $rest = preg_replace('/\d+(?:\.\d+)?\s*%|%\s*\d+(?:\.\d+)?/u', ' ', $line);
            preg_match_all('/(?<![\w.\/-])'.self::MONEY.'(?![\w\/-])/u', $rest, $m);
            // An amount with its decimals over a bare number (a stray digit OCR left).
            $amounts = array_values(array_filter($m[1], fn ($n) => str_contains($n, '.')));
            $pick = end($amounts) ?: null;
            if ($pick !== null) {
                return round((float) str_replace(',', '', $pick), 3);
            }
        }

        return null;
    }

    /** The invoice's date beside its label: 01/12/2026, 01 Dec 2026, or 1 ديسمبر 2026. */
    private function date(string $text): ?string
    {
        if (preg_match('/(?:'.self::INVOICE_DATE.')\s*[:：]?\s*(\d{1,2})\s+([\x{0621}-\x{064A}]{3,9})\s+(\d{4})/u', $text, $m)) {
            foreach (self::ARABIC_MONTHS as $prefix => $month) {
                if (str_starts_with($m[2], $prefix) && checkdate($month, (int) $m[1], (int) $m[3])) {
                    return sprintf('%04d-%02d-%02d', $m[3], $month, $m[1]);
                }
            }
        }
        $date = '(\d{1,2}\s?[\/.\-]\s?\d{1,2}\s?[\/.\-]\s?\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\s\-]+[A-Za-z]{3,9}[\s,\-]+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})';
        if (preg_match('/(?:'.self::INVOICE_DATE.')\s*[:：]?\s*'.$date.'/iu', $text, $m)) {
            return StandardPaperReader::date($m[1]);
        }

        return null;
    }

    /**
     * Who issued it: beside its label, or the first line near the top that
     * names a company - without the label that follows it on the same line.
     */
    private function supplier(string $text, array $lines, string $number): ?string
    {
        $stop = '(?=\s*(?:'.self::INVOICE_NO.'|'.self::INVOICE_DATE.'|'.self::VAT_NO.'|رقم|tel|phone|mobile|address|العنوان|cr\b)|\s*$)';
        if (preg_match('/(?:'.self::SUPPLIER.')\s*[:：]\s*(.{3,80}?)'.$stop.'/imu', $text, $m) && ($name = $this->tidyName($m[1]))) {
            return $name;
        }
        foreach (array_slice($lines, 0, 10) as $line) {
            if (preg_match('/'.self::COMPANY.'/iu', $line) && ! preg_match('/^(?:'.self::INVOICE_NO.'|'.self::INVOICE_DATE.')/iu', $line)
                && preg_match('/^(.{3,80}?)'.$stop.'/iu', $line, $m) && ($name = $this->tidyName($m[1]))) {
                // Not the invoice's own heading ("MEDICAL INVOICE").
                if (! preg_match('/invoice|فاتورة|receipt|إيصال/iu', $name)) {
                    return $name;
                }
            }
        }

        return null;
    }

    private function tidyName(string $name): ?string
    {
        $name = trim(preg_replace('/\s+/u', ' ', $name), " :-|\t");
        if (preg_match('/\p{Arabic}/u', $name)) {
            // OCR leaves Latin crumbs in an Arabic line ("aS pall").
            $name = trim(preg_replace('/\s*\b[A-Za-z]{1,5}\b\s*/u', ' ', $name));
        }

        return mb_strlen($name) >= 3 ? $name : null;
    }

    /** The invoice's heading: "Medical Invoice", "فاتورة إصلاح مركبة". */
    private function title(array $lines): ?string
    {
        foreach (array_slice($lines, 0, 6) as $line) {
            if (preg_match('/(?:tax\s*)?invoice|فاتورة|receipt|bill|إيصال/iu', $line) && mb_strlen($line) <= 60
                && ! preg_match('/(?:'.self::INVOICE_NO.'|'.self::INVOICE_DATE.')/iu', $line)) {
                $title = $this->tidyName($line);

                return $title && ! preg_match('/\p{Arabic}/u', $title) ? ucwords(mb_strtolower($title)) : $title;
            }
        }

        return null;
    }

    /** What the invoice is for, beside its label. */
    private function purpose(string $text): ?string
    {
        $found = $this->value($text, 'نوع\s*الخدمة|service\s*type|description|purpose|being\s*for|الغرض|البيان\s*:', '([^\n]{3,80})');

        return $found ? $this->tidyName($found) : null;
    }

    /**
     * The lines of the invoice: a description, the quantity, the unit price
     * and the line's amount - the unit price kept, as InvoiceReader gives it.
     *
     * @return list<array{name:string, quantity:float, amount:float}>
     */
    private function items(array $lines): array
    {
        $items = [];
        foreach ($lines as $line) {
            if (preg_match('/'.self::SUBTOTAL.'|'.self::TOTAL.'|'.self::VAT.'|discount|خصم/iu', $line)) {
                continue;
            }
            if (preg_match('/^(?:\d{1,2}\s+)?(.+?)\s+(\d{1,4}(?:\.\d+)?)\s+'.self::MONEY.'\s+'.self::MONEY.'\s*$/u', $line, $m)
                && str_contains($m[3], '.') && preg_match('/\p{L}{2,}/u', $m[1])) {
                $quantity = (float) $m[2];
                $unit = (float) str_replace(',', '', $m[3]);
                $amount = (float) str_replace(',', '', $m[4]);
                // The line must add up: quantity times the unit price is its amount.
                if ($quantity > 0 && abs($quantity * $unit - $amount) < 0.01 && ($name = $this->tidyName($m[1]))) {
                    $items[] = ['name' => $name, 'quantity' => $quantity, 'amount' => $unit];
                }
            }
        }

        return $items;
    }

    private function normalise(string $text): string
    {
        $text = preg_replace('/[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{061C}\x{0640}]/u', '', $text) ?? $text;
        if (class_exists(\Normalizer::class) && preg_match('/[\x{FB50}-\x{FDFF}\x{FE70}-\x{FEFF}]/u', $text)) {
            $text = \Normalizer::normalize($text, \Normalizer::FORM_KC) ?: $text;
        }
        $text = strtr($text, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9', '٫' => '.', '٬' => ',']);

        return preg_replace('/[ \t\x{00A0}]+/u', ' ', $text);
    }
}

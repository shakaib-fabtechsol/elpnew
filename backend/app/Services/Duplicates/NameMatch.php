<?php

namespace App\Services\Duplicates;

/**
 * Names compared the way a person would (Part II 7): "AL-NOOR Contracting
 * L.L.C." is "Al Noor Contracting", "شركة النور للمقاولات ش.م.م" is
 * "النور للمقاولات", and أحمد / احمد, فاطمة / فاطمه, مصطفى / مصطفي are the
 * same - case, spacing, punctuation, legal forms, the article and Arabic
 * letter variants and diacritics set aside.
 */
final class NameMatch
{
    /** Words of a legal form or kind of business, which say nothing of who it is. */
    private const NOISE = [
        'llc', 'saog', 'saoc', 'spc', 'co', 'company', 'est', 'establishment', 'trading', 'inc', 'ltd', 'limited',
        'corp', 'corporation', 'the', 'and', 'شركه', 'مؤسسه',
    ];

    /** The article written as a word of its own: "Al Noor", "Al-Noor", "El Noor". */
    private const ARTICLES = ['al', 'el'];

    public static function normalise(?string $name): string
    {
        $name = mb_strtolower(trim((string) $name));
        if ($name === '') {
            return '';
        }
        // Arabic: no diacritics or tatweel, one form of alef, taa marbuta and alef maqsura.
        $name = preg_replace('/[\x{0610}-\x{061A}\x{064B}-\x{065F}\x{0670}\x{06D6}-\x{06ED}\x{0640}]/u', '', $name);
        $name = strtr($name, ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ة' => 'ه', 'ى' => 'ي']);
        $name = strtr($name, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']);
        // Legal forms written with dots: L.L.C., S.A.O.G., ش.م.م, ش.م.ع.ع / ش.م.ع.م.
        $name = preg_replace('/\bl\.?\s?l\.?\s?c\b\.?|\bs\.?\s?a\.?\s?o\.?\s?[gc]\b\.?|ش\s?\.?\s?م\s?\.?\s?(?:ع\s?\.?\s?[عم]|م)\.?/u', ' ', $name);
        $name = preg_replace('/[^\p{L}\p{N}]+/u', ' ', $name);

        $words = [];
        foreach (preg_split('/\s+/u', trim($name)) as $word) {
            if ($word === '' || in_array($word, self::NOISE, true) || in_array($word, self::ARTICLES, true)) {
                continue;
            }
            // The Arabic article joined to its word: النور -> نور.
            if (mb_substr($word, 0, 2) === 'ال' && mb_strlen($word) > 4) {
                $word = mb_substr($word, 2);
            }
            $words[] = $word;
        }

        return implode(' ', $words);
    }

    /**
     * Two normalised names: "same", "similar" or null.
     *
     * Similar: the same words in another order, one name wholly within the
     * other (two words at least), or a spelling a letter or two apart.
     */
    public static function compare(string $a, string $b): ?string
    {
        if ($a === '' || $b === '') {
            return null;
        }
        if ($a === $b) {
            return 'same';
        }
        $wa = explode(' ', $a);
        $wb = explode(' ', $b);
        $sa = $wa;
        $sb = $wb;
        sort($sa);
        sort($sb);
        if ($sa === $sb) {
            return 'similar';
        }
        [$short, $long] = count($wa) <= count($wb) ? [$wa, $wb] : [$wb, $wa];
        if (count($short) >= 2 && ! array_diff($short, $long)) {
            return 'similar';
        }
        $length = max(mb_strlen($a), mb_strlen($b));
        if ($length >= 6 && 1 - self::distance($a, $b) / $length >= 0.85) {
            return 'similar';
        }

        return null;
    }

    /** Levenshtein distance counted in letters, not bytes (Arabic is multi-byte). */
    private static function distance(string $a, string $b): int
    {
        $x = mb_str_split($a);
        $y = mb_str_split($b);
        $previous = range(0, count($y));
        foreach ($x as $i => $cx) {
            $current = [$i + 1];
            foreach ($y as $j => $cy) {
                $current[] = min($previous[$j + 1] + 1, $current[$j] + 1, $previous[$j] + ($cx === $cy ? 0 : 1));
            }
            $previous = $current;
        }

        return $previous[count($y)];
    }
}

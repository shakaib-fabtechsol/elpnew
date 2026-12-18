<?php

namespace App\Services\Dashboard;

/** Small builders for the shared shape, so every category writes its figures the same way. */
final class Figures
{
    public static function balance(string $key, string $label, float|int $value, string $format = 'number', ?array $link = null, ?string $tone = null): array
    {
        return array_filter(['key' => $key, 'label' => $label, 'value' => $value, 'format' => $format, 'kind' => 'balance', 'previous' => null, 'tone' => $tone, 'link' => $link], fn ($v, $k) => $v !== null || $k === 'previous', ARRAY_FILTER_USE_BOTH);
    }

    public static function period(string $key, string $label, float|int $value, float|int|null $previous, string $format = 'number', ?array $link = null, ?string $tone = null): array
    {
        return array_filter(['key' => $key, 'label' => $label, 'value' => $value, 'format' => $format, 'kind' => 'period', 'previous' => $previous, 'tone' => $tone, 'link' => $link], fn ($v, $k) => $v !== null || $k === 'previous', ARRAY_FILTER_USE_BOTH);
    }

    public static function link(string $to, array $query = []): array
    {
        return ['to' => $to, 'query' => array_filter($query, fn ($v) => $v !== null && $v !== '' && $v !== [])];
    }

    public static function money(float|int|string|null $value): float
    {
        return round((float) $value, 3);
    }

    public static function finding(string $level, string $text, ?array $link = null): array
    {
        return array_filter(['level' => $level, 'text' => $text, 'link' => $link]);
    }
}

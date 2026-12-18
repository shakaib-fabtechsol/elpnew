<?php

namespace App\Services\Dashboard;

/**
 * The ten categories in the client's order (Part III 10): Cases | Legal
 * Services | Clients | Human Resources | Business Partners, then Financial
 * Overview | Bank Accounts | Taxes | Assets & Leases | Documents. Cases,
 * Legal Services, Taxes and Assets & Leases are drawn on the screen from
 * their modules' sample data until those modules keep records here, so they
 * are not served from this list yet.
 */
final class Categories
{
    /** @var list<class-string<Category>> */
    public const CLASSES = [
        Categories\ClientsCategory::class,
        Categories\HumanResourcesCategory::class,
        Categories\BusinessPartnersCategory::class,
        Categories\FinancialOverviewCategory::class,
        Categories\BankAccountsCategory::class,
        Categories\DocumentsCategory::class,
    ];

    /** @return list<Category> */
    public static function all(): array
    {
        return array_values(array_map(fn (string $class) => app($class), array_filter(self::CLASSES, 'class_exists')));
    }

    public static function find(string $key): ?Category
    {
        foreach (self::all() as $category) {
            if ($category->key() === $key) {
                return $category;
            }
        }

        return null;
    }
}

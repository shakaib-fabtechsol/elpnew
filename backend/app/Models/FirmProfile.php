<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The firm's own record (Firm Profile > Information). There is one row. */
class FirmProfile extends Model
{
    // Every change to the profile is kept (Part II 8).
    use Concerns\LogsProfileChanges;

    public const TYPES = ['Law Firm', 'Company'];

    /** Papers are brought up this many days before they lapse, until the firm says otherwise. */
    public const DEFAULT_EXPIRY_REMINDER_DAYS = 30;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'moj_license_expiry' => 'date:Y-m-d',
            'cr_expiry' => 'date:Y-m-d',
            'tax_expiry' => 'date:Y-m-d',
            'vat_expiry' => 'date:Y-m-d',
            'chamber_expiry' => 'date:Y-m-d',
        ];
    }

    /** The firm's record, made empty the first time it is asked for. */
    public static function current(): self
    {
        return self::query()->orderBy('id')->first() ?? self::create(['company_type' => 'Law Firm']);
    }

    /**
     * How many days before its expiry a paper counts as Expiring Soon and is
     * brought up in the bell - the firm's own setting (Part II 9). Read
     * without making the firm's record, once per request.
     */
    public static function expiryReminderDays(): int
    {
        return once(fn () => (int) (self::query()->orderBy('id')->value('expiry_reminder_days') ?? self::DEFAULT_EXPIRY_REMINDER_DAYS));
    }
}

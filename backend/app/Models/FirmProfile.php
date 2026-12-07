<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The firm's own record (Firm Profile > Information). There is one row. */
class FirmProfile extends Model
{
    public const TYPES = ['Law Firm', 'Company'];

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
}

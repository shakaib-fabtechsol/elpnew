<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * One field changed on a profile - an employee, a client, a business partner
 * or the firm (Part II 8): from what, to what, by whom, when. Written once,
 * never changed; the records issued before the change keep what they said.
 */
class ProfileChange extends Model
{
    public const UPDATED_AT = null;

    /** The profiles logged, by the name the log keeps them under. */
    public const TYPES = [
        'employee' => Employee::class,
        'client' => Client::class,
        'supplier' => Supplier::class,
        'firm' => FirmProfile::class,
        'invoice' => ClientInvoice::class,
    ];

    /**
     * Working columns that are not profile information: the Add Client
     * wizard's progress and conflict check, and the date the status history
     * already keeps.
     */
    private const IGNORED = [
        'client' => ['steps_done', 'conflict_check', 'inactive_since'],
    ];

    /** How a field reads where the plain column name would not. */
    private const LABELS = [
        'emp_no' => 'Employee No.', 'client_no' => 'Client No.', 'supplier_no' => 'Partner No.',
        'name_ar' => 'Name (Arabic)', 'name_en' => 'Name (English)', 'short_name_ar' => 'Short Name (Arabic)',
        'firm_bank_account_id' => 'Firm Bank Account', 'account_no' => 'Account No.', 'bank' => 'Bank Name',
        'payment_terms_days' => 'Invoice Payment Terms (Days)', 'commercial_registration' => 'CR No.',
        'cr_number' => 'CR No.', 'moj_license_no' => 'MOJ License No.', 'moj_license_expiry' => 'MOJ License Expiry',
        'account_with_iban' => 'Account with IBAN', 'swift_code' => 'SWIFT Code', 'swift' => 'SWIFT',
        'cancelled_at' => 'Cancelled On', 'cancelled_by' => 'Cancelled By', 'cancelled_by_role' => 'Cancelled By (Role)',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public static function typeOf(Model $model): string
    {
        return (string) array_search($model::class, self::TYPES, true);
    }

    /** @return list<string> */
    public static function ignoredFor(Model $model): array
    {
        return self::IGNORED[self::typeOf($model)] ?? [];
    }

    /** "vat_no" -> "VAT No.", "iban" -> "IBAN". */
    public static function label(string $field): string
    {
        if (isset(self::LABELS[$field])) {
            return self::LABELS[$field];
        }
        $words = explode(' ', Str::headline(preg_replace('/_id$/', '', $field)));
        $words = array_map(fn ($word) => match (strtolower($word)) {
            'vat', 'cr', 'iban', 'tin', 'poa', 'id', 'cv', 'sp', 'moj' => strtoupper($word),
            'no' => 'No.',
            default => $word,
        }, $words);

        return implode(' ', $words);
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'field' => $this->field,
            'label' => self::label($this->field),
            'from' => $this->old_value,
            'to' => $this->new_value,
            'by' => $this->by_name,
            'at' => $this->created_at?->timezone(config('app.timezone'))->toIso8601String(),
        ];
    }
}

<?php

namespace App\Services\Duplicates;

use App\Models\Client;
use App\Models\ClientContract;
use App\Models\Employee;
use App\Models\Supplier;
use Illuminate\Support\Collection;

/**
 * Possible duplicates of a record being added (Part II 7): Add Client, Add
 * Employee and Add Business Partner check what is typed against the records
 * already kept - the same identifier (Civil ID, passport, CR, VAT or tax
 * number, email, phone) or the same or a near name, in Arabic or English.
 *
 * A match is only a warning: the person adding may go on once they have seen
 * it. Where a hard uniqueness rule already stands (an employee's Civil ID and
 * work email, a partner's CR and VAT number) the match says so - saving is
 * still refused by the form's own validation.
 *
 * Each match:
 *   { kind, id, number, name, nameAr, status, url,
 *     strength: exact | similar, reasons: [label], blocking: bool, ...extra }
 */
class DuplicateFinder
{
    /** How many matches are returned at most, the strongest first. */
    public const LIMIT = 10;

    /** What each identifier is called, and how its values are compared. */
    private const IDENTIFIERS = [
        'reference' => ['Civil ID / CR No.', 'id'],
        'civilId' => ['Civil ID', 'id'],
        'passport' => ['Passport No.', 'id'],
        'cr' => ['CR No.', 'id'],
        'vat' => ['VAT No.', 'id'],
        'tin' => ['Tax No.', 'id'],
        'workEmail' => ['Work Email', 'email'],
        'email' => ['Email', 'email'],
        'phone' => ['Phone', 'phone'],
    ];

    /**
     * Clients, cancelled ones too: the firm may have acted for them before.
     *
     * @param  array{nameAr?:?string,nameEn?:?string,reference?:?string,vatNo?:?string,tin?:?string,emails?:?array,phones?:?array}  $input
     */
    public function clients(array $input, ?int $exceptId = null): array
    {
        $records = Client::withTrashed()->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))->get();

        return $this->find(
            $records,
            [$input['nameAr'] ?? null, $input['nameEn'] ?? null],
            [
                'reference' => [$input['reference'] ?? null],
                'vat' => [$input['vatNo'] ?? null],
                'tin' => [$input['tin'] ?? null],
                'email' => (array) ($input['emails'] ?? []),
                'phone' => (array) ($input['phones'] ?? []),
            ],
            fn (Client $c) => [$c->name_ar, $c->name_en],
            fn (Client $c) => [
                'reference' => [$c->reference_no],
                'vat' => [$c->vat_no],
                'tin' => [$c->tin],
                'email' => (array) ($c->emails ?? []),
                'phone' => (array) ($c->phones ?? []),
            ],
            fn (Client $c) => [
                'kind' => 'client',
                'id' => $c->id,
                'number' => $c->client_no,
                // As step 1 of Add New Client has always read it.
                'clientNo' => $c->client_no,
                'name' => $c->displayName(),
                'nameAr' => $c->name_ar,
                'status' => $c->trashed() ? 'Cancelled' : $c->status,
                'registrationDate' => $c->registration_date?->format('Y-m-d'),
                'cancelledAt' => $c->deleted_at?->format('Y-m-d'),
                'url' => '/clients/'.$c->id,
            ],
        );
    }

    /**
     * Conflict of interest (Part II 7): parties named on clients' contracts -
     * the other side of a matter the firm acts in. Opponents of cases join
     * here once the Cases module keeps them.
     */
    public function relatedParties(array $input, ?int $exceptClientId = null): array
    {
        $contracts = ClientContract::query()
            ->whereNotNull('party')->where('party', '!=', '')
            ->when($exceptClientId, fn ($q) => $q->where('client_id', '!=', $exceptClientId))
            ->with(['client' => fn ($q) => $q->withTrashed()])
            ->get();

        return $this->find(
            $contracts,
            [$input['nameAr'] ?? null, $input['nameEn'] ?? null],
            [],
            fn (ClientContract $c) => [$c->party],
            fn () => [],
            fn (ClientContract $c) => [
                'kind' => 'party',
                'id' => $c->client_id,
                'number' => $c->client?->client_no,
                'name' => $c->party,
                'nameAr' => null,
                'status' => 'Party on '.($c->client?->displayName() ?? 'a client').($c->file_no ? "'s file ".$c->file_no : "'s contract"),
                'url' => '/clients/'.$c->client_id,
            ],
        );
    }

    /**
     * Employees, archived ones too. A Civil ID or work email held by another
     * employee on record is refused on saving (EmployeeRequest).
     *
     * @param  array{name?:?string,nameAr?:?string,civilId?:?string,passportNumber?:?string,workEmail?:?string,personalEmail?:?string,phone?:?string,workPhone?:?string}  $input
     */
    public function employees(array $input, ?int $exceptId = null): array
    {
        $records = Employee::withTrashed()->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))->get();

        return $this->find(
            $records,
            [$input['name'] ?? null, $input['nameAr'] ?? null],
            [
                'civilId' => [$input['civilId'] ?? null],
                'passport' => [$input['passportNumber'] ?? null],
                'workEmail' => [$input['workEmail'] ?? null],
                'email' => [$input['workEmail'] ?? null, $input['personalEmail'] ?? null],
                'phone' => [$input['phone'] ?? null, $input['workPhone'] ?? null],
            ],
            fn (Employee $e) => [$e->name, $e->name_ar],
            fn (Employee $e) => [
                'civilId' => [$e->civil_id],
                'passport' => [$e->passport_number],
                'workEmail' => [$e->work_email],
                'email' => [$e->work_email, $e->personal_email],
                'phone' => [$e->phone, $e->work_phone],
            ],
            fn (Employee $e) => [
                'kind' => 'employee',
                'id' => $e->id,
                'number' => $e->emp_no,
                'name' => $e->name,
                'nameAr' => $e->name_ar,
                'status' => $e->trashed() ? 'Archived' : $e->status,
                'url' => '/employees/'.$e->id,
            ],
            fn (Employee $e, array $keys) => ! $e->trashed() && (bool) array_intersect($keys, ['civilId', 'workEmail']),
        );
    }

    /**
     * Business partners, inactive ones too. A CR or VAT number another
     * partner holds is refused on saving (SupplierController).
     *
     * @param  array{name?:?string,commercialRegistration?:?string,vatNumber?:?string,taxIdentificationNumber?:?string,email?:?string,phone?:?string}  $input
     */
    public function suppliers(array $input, ?int $exceptId = null): array
    {
        $records = Supplier::withTrashed()->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))->get();

        return $this->find(
            $records,
            [$input['name'] ?? null],
            [
                'cr' => [$input['commercialRegistration'] ?? null],
                'vat' => [$input['vatNumber'] ?? null],
                'tin' => [$input['taxIdentificationNumber'] ?? null],
                'email' => [$input['email'] ?? null],
                'phone' => [$input['phone'] ?? null],
            ],
            fn (Supplier $s) => [$s->name],
            fn (Supplier $s) => [
                'cr' => [$s->commercial_registration],
                'vat' => [$s->vat_number],
                'tin' => [$s->tax_identification_number],
                'email' => [$s->email],
                'phone' => [$s->phone],
            ],
            fn (Supplier $s) => [
                'kind' => 'supplier',
                'id' => $s->id,
                'number' => $s->supplier_no,
                'name' => $s->name,
                'nameAr' => null,
                'status' => $s->trashed() ? 'Deleted' : $s->status,
                'partnerType' => $s->partner_type,
                'url' => '/business-partners/'.$s->id,
            ],
            fn (Supplier $s, array $keys) => ! $s->trashed() && (bool) array_intersect($keys, ['cr', 'vat']),
        );
    }

    /* ------------------------------------------------------------ matching */

    /**
     * @param  list<?string>  $names  the names typed
     * @param  array<string, list<?string>>  $identifiers  key => values typed
     * @param  \Closure(mixed): list<?string>  $theirNames
     * @param  \Closure(mixed): array<string, list<?string>>  $theirIdentifiers
     * @param  \Closure(mixed): array  $describe
     * @param  (\Closure(mixed, list<string>): bool)|null  $blocking
     */
    private function find(Collection $records, array $names, array $identifiers, \Closure $theirNames, \Closure $theirIdentifiers, \Closure $describe, ?\Closure $blocking = null): array
    {
        $mine = array_values(array_unique(array_filter(array_map([NameMatch::class, 'normalise'], $names))));
        $ids = [];
        foreach ($identifiers as $key => $values) {
            $ids[$key] = array_values(array_filter(array_map(fn ($v) => self::plainIdentifier($key, $v), $values)));
        }
        if (! $mine && ! array_filter($ids)) {
            return [];
        }

        $found = [];
        foreach ($records as $record) {
            $keys = [];
            foreach ($theirIdentifiers($record) as $key => $values) {
                $theirs = array_filter(array_map(fn ($v) => self::plainIdentifier($key, $v), $values));
                if (($ids[$key] ?? []) && array_intersect($ids[$key], $theirs)) {
                    $keys[] = $key;
                }
            }

            // The closest name match: the same (once normalised) beats a near one.
            $nameHit = null;
            $theirs = array_filter(array_map([NameMatch::class, 'normalise'], $theirNames($record)));
            foreach ($mine as $one) {
                foreach ($theirs as $other) {
                    $hit = NameMatch::compare($one, $other);
                    if ($hit === 'same' || ($hit === 'similar' && $nameHit === null)) {
                        $nameHit = $hit;
                    }
                }
            }

            if (! $keys && ! $nameHit) {
                continue;
            }
            $reasons = array_values(array_unique(array_map(fn ($key) => self::IDENTIFIERS[$key][0], $keys)));
            if ($nameHit) {
                $reasons[] = $nameHit === 'same' ? 'Same name' : 'Similar name';
            }
            $found[] = [
                ...$describe($record),
                'strength' => $keys || $nameHit === 'same' ? 'exact' : 'similar',
                'reasons' => $reasons,
                'blocking' => $blocking ? $blocking($record, $keys) : false,
                // How strong, to order by: identifiers first, then the same name.
                '_rank' => count($keys) * 10 + ($nameHit === 'same' ? 5 : ($nameHit ? 1 : 0)),
            ];
        }

        usort($found, fn ($a, $b) => $b['_rank'] <=> $a['_rank']);

        return array_map(function ($match) {
            unset($match['_rank']);

            return $match;
        }, array_slice($found, 0, self::LIMIT));
    }

    /** An identifier as it is compared: without spaces, dashes or case; a phone by its last 8 digits. */
    private static function plainIdentifier(string $key, mixed $value): string
    {
        $value = trim((string) $value);
        if ($value === '') {
            return '';
        }

        return match (self::IDENTIFIERS[$key][1]) {
            'email' => mb_strtolower($value),
            'phone' => strlen($digits = preg_replace('/\D+/', '', $value)) >= 7 ? substr($digits, -8) : '',
            default => strtoupper(preg_replace('/[\s\-\/.]+/', '', $value)),
        };
    }
}

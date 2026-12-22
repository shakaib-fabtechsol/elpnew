<?php

namespace App\Services\Dashboard\Categories;

use App\Models\Client;
use App\Models\ClientDocument;
use App\Models\Employee;
use App\Models\EmployeeDocument;
use App\Models\FirmDocument;
use App\Models\FirmProfile;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Models\User;
use App\Services\Dashboard\Categories\Concerns\ReadsPeriods;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Permissions\Access;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Documents (Part III 10.1): where the papers on file stand across the firm,
 * its clients, its business partners and its employees - valid, expiring
 * soon, expired, or required and missing - read today, the way each owner's
 * own list reads them:
 *
 *   firm       the licence papers whose number the firm profile holds; their
 *              expiry is the profile's (cr, moj, chamber, tax, vat)
 *   clients    Client::documentState (active clients)
 *   partners   current papers and Supplier::REQUIRED_DOCUMENTS (active partners)
 *   employees  EmployeeDocument::statusAmong, the firm's warning window, and the
 *              papers the record gives reason to expect (employeeData.js
 *              requiredDocumentTypes; active employees)
 *
 * Only current versions count (Part II 9). Each owner's papers are shown only
 * to those who may see them. Only employees are kept by branch, so the branch
 * filter narrows the employee papers alone.
 */
class DocumentsCategory implements Category
{
    use ReadsPeriods;

    public const OWNERS = [
        'firm' => ['Firm', 'firmSettings.view'],
        'clients' => ['Clients', 'clients.view'],
        'partners' => ['Business Partners', 'suppliers.view'],
        'employees' => ['Employees', 'employeeDocuments.view'],
    ];

    public const STATUSES = ['valid' => 'Valid', 'expiring' => 'Expiring Soon', 'expired' => 'Expired', 'missing' => 'Missing'];

    /** The firm's papers that run out: card => [profile number, profile expiry, name]. */
    private const FIRM_PAPERS = [
        'cr' => ['cr_number', 'cr_expiry', 'Commercial Registration'],
        'moj' => ['moj_license_no', 'moj_license_expiry', 'Ministry of Justice License'],
        'chamber' => ['chamber_no', 'chamber_expiry', 'Chamber of Commerce Certificate'],
        'tax' => ['tax_registration_no', 'tax_expiry', 'Tax Registration Certificate'],
        'vat' => ['vat_registration_no', 'vat_expiry', 'VAT Registration Certificate'],
    ];

    /** The papers an employee's saved record asks for: type => the field it is a copy of. */
    private const EMPLOYEE_PAPERS = [
        'National ID' => 'civil_id',
        'Residence Card' => 'civil_id',
        'Passport' => 'passport_number',
        EmployeeDocument::LAWYER_TYPE => 'lawyer_card_no',
    ];

    /** The windows of the "expiring" table. */
    public const WINDOWS = [30, 60, 90];

    public function key(): string
    {
        return 'documents';
    }

    public function title(): string
    {
        return 'Documents';
    }

    public function filters(): array
    {
        return ['branch'];
    }

    public function allows(User $user): bool
    {
        return Access::allows($user, ...array_column(self::OWNERS, 1));
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $today = CarbonImmutable::today();
        $owners = array_filter(self::OWNERS, fn (array $owner) => Access::allows($user, $owner[1]));

        // One row per paper (or missing paper): owner, whose, type, expiry, status.
        $papers = collect();
        foreach (array_keys($owners) as $owner) {
            $papers = $papers->concat(match ($owner) {
                'firm' => $this->firm($today),
                'clients' => $this->clients($today),
                'partners' => $this->partners($today),
                'employees' => $this->employees($filters, $user, $today),
            });
        }

        $count = fn (string $status) => $papers->where('status', $status)->count();
        $kpis = array_map(
            fn (string $status, string $label) => Figures::balance($status, $label, $count($status), 'number', null, match ($status) {
                'valid' => 'good',
                'expired', 'missing' => $count($status) ? 'bad' : null,
                default => null,
            }),
            array_keys(self::STATUSES),
            self::STATUSES,
        );

        $charts = [[
            'key' => 'statusByOwner',
            'title' => 'Document Status by Owner',
            'type' => 'bars',
            'format' => 'number',
            'series' => array_map(fn (string $status, string $label) => [
                'name' => $label,
                'points' => array_map(fn (string $owner) => [
                    'label' => self::OWNERS[$owner][0],
                    'value' => $papers->where('owner', $owner)->where('status', $status)->count(),
                    'link' => $this->link($owner, $status, $filters),
                ], array_keys($owners)),
            ], array_keys(self::STATUSES), self::STATUSES),
        ]];

        $soon = $papers->filter(fn (array $p) => $p['expiry'] && $p['days'] >= 0 && $p['days'] <= max(self::WINDOWS))->sortBy('days');
        $tables = [[
            'key' => 'expiring',
            'title' => 'Expiring in the Next 90 Days',
            'columns' => [
                ['key' => 'owner', 'label' => 'Owner Type'],
                ['key' => 'name', 'label' => 'Name'],
                ['key' => 'document', 'label' => 'Document'],
                ['key' => 'expiry', 'label' => 'Expiry Date'],
                ['key' => 'days', 'label' => 'Days Left', 'format' => 'number'],
                ['key' => 'window', 'label' => 'Within'],
            ],
            'rows' => $soon->take(10)->map(fn (array $p) => [
                'owner' => self::OWNERS[$p['owner']][0],
                'name' => $p['name'],
                'document' => $p['type'],
                'expiry' => $p['expiry'],
                'days' => $p['days'],
                'window' => collect(self::WINDOWS)->first(fn (int $w) => $p['days'] <= $w).' days',
                'link' => $p['link'],
            ])->values()->all(),
        ]];

        $findings = [];
        foreach (array_keys($owners) as $owner) {
            $expired = $papers->where('owner', $owner)->where('status', 'expired')->count();
            $missing = $papers->where('owner', $owner)->where('status', 'missing')->count();
            if ($expired) {
                $findings[] = Figures::finding('risk', self::OWNERS[$owner][0].': '.$this->plural($expired, 'expired document').'.', $this->link($owner, 'expired', $filters));
            }
            if ($missing) {
                $findings[] = Figures::finding('attention', self::OWNERS[$owner][0].': '.$this->plural($missing, 'required document').' missing.', $this->link($owner, 'missing', $filters));
            }
        }

        return ['kpis' => $kpis, 'charts' => $charts, 'tables' => $tables, 'findings' => $findings];
    }

    /** The list each owner's papers are read on, narrowed to the status chosen. */
    private function link(string $owner, string $status, DashboardFilters $filters): array
    {
        return match ($owner) {
            'firm' => Figures::link('/settings/firm'),
            'clients' => Figures::link('/clients', ['status' => 'Active', 'documents' => $status === 'valid' ? null : [$status]]),
            'partners' => Figures::link('/business-partners', ['status' => 'Active', 'documents' => [$status === 'valid' ? 'complete' : $status]]),
            'employees' => Figures::link('/employees', [...$this->branchQuery($filters), 'status' => 'Active', 'documentStatus' => $status === 'valid' ? null : [self::STATUSES[$status]]]),
        };
    }

    private function row(string $owner, string $name, string $type, ?CarbonImmutable $expiry, string $status, array $link, CarbonImmutable $today): array
    {
        return [
            'owner' => $owner, 'name' => $name, 'type' => $type, 'status' => $status, 'link' => $link,
            'expiry' => $expiry?->toDateString(),
            'days' => $expiry ? (int) $today->diffInDays($expiry, false) : null,
        ];
    }

    private function stateOf(?CarbonImmutable $expiry, CarbonImmutable $today, int $warning): string
    {
        return match (true) {
            $expiry === null => 'valid',
            $expiry->lt($today) => 'expired',
            $expiry->lte($today->addDays($warning)) => 'expiring',
            default => 'valid',
        };
    }

    private function firm(CarbonImmutable $today): Collection
    {
        $profile = FirmProfile::query()->orderBy('id')->first();
        if (! $profile) {
            return collect();
        }
        $onFile = FirmDocument::query()->current()->pluck('type')->unique();
        $warning = FirmProfile::expiryReminderDays();
        $name = (string) ($profile->name_en ?: $profile->name_ar ?: 'Firm');
        $link = Figures::link('/settings/firm');

        return collect(self::FIRM_PAPERS)
            ->filter(fn (array $paper) => filled($profile->{$paper[0]}))
            ->map(function (array $paper, string $card) use ($profile, $onFile, $warning, $name, $link, $today) {
                $expiry = $profile->{$paper[1]} ? CarbonImmutable::parse($profile->{$paper[1]})->startOfDay() : null;

                return $this->row('firm', $name, $paper[2], $expiry, $onFile->contains($card) ? $this->stateOf($expiry, $today, $warning) : 'missing', $link, $today);
            })->values();
    }

    private function clients(CarbonImmutable $today): Collection
    {
        $warning = FirmProfile::expiryReminderDays();

        return Client::query()->where('status', 'Active')->with('documents')->get()->flatMap(function (Client $client) use ($today, $warning) {
            $link = Figures::link('/clients/'.$client->id);
            $state = $client->documentState();
            // The latest copy of each type is the one that counts, as documentState reads it.
            $current = $client->documents->filter(fn (ClientDocument $d) => $d->replaced_by_id === null)->sortByDesc('uploaded_at')->unique('type');
            $rows = $current->map(fn (ClientDocument $d) => $this->row('clients', $client->displayName(), $d->type, $d->expiry ? CarbonImmutable::parse($d->expiry) : null, $this->stateOf($d->expiry ? CarbonImmutable::parse($d->expiry) : null, $today, $warning), $link, $today));

            return $rows->concat(array_map(fn (string $type) => $this->row('clients', $client->displayName(), $type, null, 'missing', $link, $today), $state['missing']))->values();
        });
    }

    private function partners(CarbonImmutable $today): Collection
    {
        $warning = FirmProfile::expiryReminderDays();

        return Supplier::query()->where('status', 'Active')->with(['documents' => fn ($q) => $q->whereNull('replaced_by_id')])->get()->flatMap(function (Supplier $partner) use ($today, $warning) {
            $link = Figures::link('/business-partners/'.$partner->id);
            $rows = $partner->documents->map(fn (SupplierDocument $d) => $this->row('partners', $partner->name, $d->type, $d->expiry ? CarbonImmutable::parse($d->expiry) : null, $this->stateOf($d->expiry ? CarbonImmutable::parse($d->expiry) : null, $today, $warning), $link, $today));
            $missing = array_diff(Supplier::REQUIRED_DOCUMENTS[$partner->partner_type] ?? [], $partner->documents->pluck('type')->all());

            return $rows->concat(array_map(fn (string $type) => $this->row('partners', $partner->name, $type, null, 'missing', $link, $today), array_values($missing)))->values();
        });
    }

    private function employees(DashboardFilters $filters, User $user, CarbonImmutable $today): Collection
    {
        return Access::restrict(Employee::query(), $user, 'id')
            ->where('status', 'Active')
            ->when($filters->branch, fn ($q) => $q->where('branch', $filters->branch->name))
            ->with('documents')
            ->get()
            ->flatMap(function (Employee $employee) use ($today) {
                $link = Figures::link('/employees/'.$employee->id);
                $papers = $employee->documents;
                $rows = collect();
                foreach ($papers as $paper) {
                    $status = $paper->statusAmong($papers);
                    if ($status === 'Archived') {
                        continue;
                    }
                    $rows->push($this->row('employees', $employee->name, $paper->type, $paper->expiry ? CarbonImmutable::parse($paper->expiry) : null, match ($status) {
                        'Expired' => 'expired',
                        'Expiring Soon' => 'expiring',
                        default => 'valid',
                    }, $link, $today));
                }
                // The National ID and the Residence Card both stand for the Civil ID: either answers for it.
                $identity = $employee->nationality === 'Omani' ? 'National ID' : 'Residence Card';
                foreach (self::EMPLOYEE_PAPERS as $type => $field) {
                    if (in_array($type, ['National ID', 'Residence Card'], true) && $type !== $identity) {
                        continue;
                    }
                    $filed = in_array($type, ['National ID', 'Residence Card'], true)
                        ? $papers->contains(fn ($p) => in_array($p->type, ['National ID', 'Residence Card'], true))
                        : $papers->contains('type', $type);
                    if (filled($employee->{$field}) && ! $filed) {
                        $rows->push($this->row('employees', $employee->name, $type, null, 'missing', $link, $today));
                    }
                }

                return $rows;
            });
    }
}

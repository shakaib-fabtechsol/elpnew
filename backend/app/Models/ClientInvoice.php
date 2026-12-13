<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An invoice the firm raised to a client, on one of the client's cases. */
class ClientInvoice extends Model
{
    public const STAGES = ['Pre-Litigation', 'Primary', 'Appeal', 'Supreme', 'Execution'];

    /** Where an invoice stands, as the Invoices page's cards count it. */
    public const STATUSES = ['Unpaid', 'Partially Paid', 'Paid', 'Cancelled'];

    /** Why an invoice is cancelled. */
    public const CANCELLATION_REASONS = ['Client Request', 'Duplicate Invoice', 'Incorrect Amount', 'Case Settled', 'Other'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'amount' => 'decimal:3',
            'paid_amount' => 'decimal:3',
            'paid_at' => 'date:Y-m-d',
            'cancelled_at' => 'datetime',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    /** What is still owed: a part-paid invoice is unpaid for its balance. */
    public function unpaid(): float
    {
        return round(max(0, (float) $this->amount - (float) $this->paid_amount), 3);
    }

    public function status(): string
    {
        return match (true) {
            $this->cancelled_at !== null => 'Cancelled',
            $this->unpaid() <= 0 => 'Paid',
            (float) $this->paid_amount > 0 => 'Partially Paid',
            default => 'Unpaid',
        };
    }

    /**
     * The client's agreed payment period, when one is set: the due date is
     * counted from it, so a change to the terms moves every open invoice's
     * due date with it.
     */
    public function paymentTerms(): ?int
    {
        $days = $this->client?->payment_terms_days;

        return $days === null ? null : (int) $days;
    }

    /** The invoice date plus the client's payment terms; else the date it was raised with. */
    public function dueDate(): ?CarbonImmutable
    {
        $terms = $this->paymentTerms();
        if ($terms !== null && $this->invoice_date) {
            return CarbonImmutable::parse($this->invoice_date)->addDays($terms);
        }

        return $this->due_date ? CarbonImmutable::parse($this->due_date) : null;
    }

    /**
     * Days past the due date for an invoice still owed (unpaid or part paid);
     * 0 within the period; null when it is settled, cancelled or has no due date.
     */
    public function overdueDays(): ?int
    {
        $due = $this->dueDate();
        if (! $due || ! in_array($this->status(), ['Unpaid', 'Partially Paid'], true)) {
            return null;
        }
        $today = CarbonImmutable::today();

        return $today->gt($due) ? (int) $due->diffInDays($today) : 0;
    }

    /** Days left before the due date, for an invoice still owed and within its period. */
    public function daysLeft(): ?int
    {
        $due = $this->dueDate();
        if (! $due || $this->overdueDays() !== 0) {
            return null;
        }

        return (int) CarbonImmutable::today()->diffInDays($due);
    }

    /** A row of the Invoices page. */
    public function toListRow(): array
    {
        $client = $this->client;

        return [
            ...$this->toRow(),
            'clientId' => $this->client_id,
            'clientName' => $client?->displayName(),
            'clientNo' => $client?->client_no,
            'clientRef' => $client?->reference_no,
            'updatedAt' => $this->updated_at?->format('Y-m-d'),
            'paid' => number_format((float) $this->paid_amount, 3, '.', ''),
            'status' => $this->status(),
            'paymentTerms' => $this->paymentTerms(),
            'dueDate' => $this->dueDate()?->format('Y-m-d'),
            'overdueDays' => $this->overdueDays(),
            'daysLeft' => $this->daysLeft(),
            'paidAt' => $this->paid_at?->format('Y-m-d'),
            'cancelledAt' => $this->cancelled_at?->format('Y-m-d'),
            'cancelledBy' => $this->cancelled_by,
            'cancelledByRole' => $this->cancelled_by_role,
            'cancellationReason' => $this->cancellation_reason,
        ];
    }

    /** The window's row. */
    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'invoiceNo' => $this->invoice_no,
            'description' => $this->description,
            'fileNo' => $this->file_no,
            'opponent' => $this->opponent,
            'stage' => $this->stage,
            'reason' => $this->reason,
            'invoiceDate' => $this->invoice_date?->format('Y-m-d'),
            'dueDate' => $this->dueDate()?->format('Y-m-d'),
            'amount' => number_format((float) $this->amount, 3, '.', ''),
            'unpaid' => number_format($this->unpaid(), 3, '.', ''),
        ];
    }
}

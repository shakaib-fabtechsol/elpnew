<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An invoice the firm raised to a client, on one of the client's cases. */
class ClientInvoice extends Model
{
    public const STAGES = ['Pre-Litigation', 'Primary', 'Appeal', 'Supreme', 'Execution'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'amount' => 'decimal:3',
            'paid_amount' => 'decimal:3',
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
            'dueDate' => $this->due_date?->format('Y-m-d'),
            'amount' => number_format((float) $this->amount, 3, '.', ''),
            'unpaid' => number_format($this->unpaid(), 3, '.', ''),
        ];
    }
}

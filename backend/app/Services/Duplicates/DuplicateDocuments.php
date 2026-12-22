<?php

namespace App\Services\Duplicates;

use App\Models\EntitlementRequest;
use App\Models\PaymentRequest;
use Illuminate\Database\Eloquent\Builder;

/**
 * Invoices and receipts that may already have been claimed (Part IV 13.13),
 * in payment requests and employees' claims alike, whoever submitted them.
 *
 * A match is the same invoice number from the same supplier, or the same
 * supplier, invoice date and amount. Numbers are compared without spaces,
 * dashes or case ("INV-001" = "inv 001"). Refused and cancelled claims do
 * not count. A match is flagged for an authorised reviewer - it never
 * refuses the claim by itself.
 */
final class DuplicateDocuments
{
    /**
     * @param  array{invoiceNo?: ?string, supplierId?: ?int, supplierName?: ?string, invoiceDate?: ?string, total?: ?float}  $doc
     * @param  array{payment?: ?int, claim?: ?int}  $except  the record being checked itself
     * @return list<array{source: string, id: int, ref: string, by: ?string, invoiceNo: ?string, invoiceDate: ?string, supplier: ?string, total: ?float, why: string}>
     */
    public function find(array $doc, array $except = []): array
    {
        $number = self::plain($doc['invoiceNo'] ?? null);
        $supplierId = $doc['supplierId'] ?? null;
        $supplierName = mb_strtolower(trim((string) ($doc['supplierName'] ?? '')));
        $date = $doc['invoiceDate'] ?? null;
        $total = isset($doc['total']) ? round((float) $doc['total'], 3) : null;
        if ($number === '' && ! ($supplierId || $supplierName)) {
            return [];
        }

        $sameSupplier = fn (?int $id, ?string $name) => ($supplierId && $id === $supplierId)
            || ($supplierName !== '' && mb_strtolower(trim((string) $name)) === $supplierName);
        $why = function (bool $supplier, ?string $theirNumber, ?string $theirDate, ?float $theirTotal) use ($number, $date, $total): ?string {
            if ($number !== '' && self::plain($theirNumber) === $number && $supplier) {
                return 'Same invoice number from the same supplier';
            }
            if ($supplier && $date && $theirDate === $date && $total !== null && $theirTotal !== null && abs($theirTotal - $total) < 0.01) {
                return 'Same supplier, date and amount';
            }

            return null;
        };

        $found = [];

        PaymentRequest::query()
            ->with(['lines', 'creator:id,name'])
            ->where('status', '!=', 'rejected')
            ->when($except['payment'] ?? null, fn (Builder $q, int $id) => $q->whereKeyNot($id))
            ->where(fn (Builder $q) => $q
                ->when($supplierId, fn (Builder $q) => $q->orWhere('supplier_id', $supplierId))
                ->when($supplierName !== '', fn (Builder $q) => $q->orWhereRaw('lower(supplier_name) = ?', [$supplierName])))
            ->limit(500)->get()
            ->each(function (PaymentRequest $one) use (&$found, $sameSupplier, $why) {
                $reason = $why($sameSupplier($one->supplier_id, $one->supplier_name), $one->invoice_number, $one->invoice_date?->format('Y-m-d'), $one->total());
                if ($reason) {
                    $found[] = [
                        'source' => 'payment', 'id' => $one->id, 'ref' => $one->request_no ?: $one->reference,
                        'by' => $one->created_by_name, 'invoiceNo' => $one->invoice_number,
                        'invoiceDate' => $one->invoice_date?->format('Y-m-d'), 'supplier' => $one->supplier_name,
                        'total' => $one->total(), 'why' => $reason,
                    ];
                }
            });

        EntitlementRequest::query()
            ->with(['employee:id,name', 'supplier:id,name'])
            ->whereNotNull('invoice_no')
            ->whereNotIn('status', ['Rejected', 'Cancelled'])
            ->when($except['claim'] ?? null, fn (Builder $q, int $id) => $q->whereKeyNot($id))
            ->where(fn (Builder $q) => $q
                ->when($supplierId, fn (Builder $q) => $q->orWhere('supplier_id', $supplierId))
                ->when($number !== '', fn (Builder $q) => $q->orWhereNotNull('invoice_no')))
            ->limit(2000)->get()
            ->each(function (EntitlementRequest $one) use (&$found, $sameSupplier, $why) {
                $invoice = $one->invoice ?? [];
                $name = $one->supplier?->name ?? ($invoice['supplierName'] ?? null);
                $reason = $why($sameSupplier($one->supplier_id, $name), $one->invoice_no, $invoice['invoiceDate'] ?? null, isset($invoice['total']) ? (float) $invoice['total'] : null);
                if ($reason) {
                    $found[] = [
                        'source' => 'claim', 'id' => $one->id, 'ref' => $one->entitlement_no ?: $one->request_no,
                        'by' => $one->employee?->name, 'invoiceNo' => $one->invoice_no,
                        'invoiceDate' => $invoice['invoiceDate'] ?? null, 'supplier' => $name,
                        'total' => isset($invoice['total']) ? round((float) $invoice['total'], 3) : null, 'why' => $reason,
                    ];
                }
            });

        return array_slice($found, 0, 10);
    }

    /** "INV-001 " -> "inv001". */
    public static function plain(?string $number): string
    {
        return preg_replace('/[^a-z0-9]+/', '', mb_strtolower((string) $number)) ?? '';
    }
}

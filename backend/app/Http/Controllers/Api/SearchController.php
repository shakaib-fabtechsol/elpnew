<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\Employee;
use App\Models\EmployeeDocument;
use App\Models\Message;
use App\Models\Supplier;
use App\Models\Task;
use App\Models\User;
use App\Services\Permissions\Access;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Global Search (Global Header & Navigation 2.2): the records behind the
 * header's search window, grouped by kind, each with what its preview shows.
 *
 *   GET /search?q=   at most 8 of each kind
 *
 * Only what the person may see is ever looked at - a kind they have no
 * access to is not searched at all, and people's records stay within the
 * reach of their record access - so a record they may not open is neither
 * listed nor previewed (acceptance criterion 1). Cases and legal services
 * are searched on the screen until they have tables of their own.
 */
class SearchController extends Controller
{
    private const EACH = 8;

    public function __invoke(Request $request): JsonResponse
    {
        $q = trim((string) $request->validate(['q' => ['required', 'string', 'min:2', 'max:100']])['q']);
        $user = $request->user();
        $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q).'%';

        $results = [
            ...$this->clients($user, $like),
            ...$this->employees($user, $like),
            ...$this->partners($user, $like),
            ...$this->documents($user, $like),
            ...$this->invoices($user, $like),
            ...$this->tasks($user, $like),
            ...$this->appointments($user, $like),
            ...$this->messages($user, $like),
        ];

        return response()->json(['data' => $results]);
    }

    private function clients(User $user, string $like): array
    {
        if (! Access::allows($user, 'clients.view')) {
            return [];
        }

        return Client::query()
            ->where(fn (Builder $q) => $q->where('name_en', 'like', $like)->orWhere('name_ar', 'like', $like)->orWhere('client_no', 'like', $like)->orWhere('reference_no', 'like', $like))
            ->limit(self::EACH)->get()
            ->map(fn (Client $client) => $this->row('clients', $client->id, $client->name_en ?: $client->name_ar, 'Client · '.$client->client_no, '/clients/'.$client->id, [
                'Client No.' => $client->client_no,
                'Type' => $client->type,
                'Reference' => $client->reference_no,
                'Registered' => $client->registration_date?->format('j M Y'),
            ]))->all();
    }

    private function employees(User $user, string $like): array
    {
        if (! Access::allows($user, 'employees.view') && ! $user->employee_id) {
            return [];
        }
        $query = Employee::query()->where(fn (Builder $q) => $q->where('name', 'like', $like)->orWhere('name_ar', 'like', $like)->orWhere('emp_no', 'like', $like));
        // Without the permission, only their own record.
        Access::allows($user, 'employees.view') ? Access::restrict($query, $user, 'id') : $query->whereKey($user->employee_id);

        return $query->limit(self::EACH)->get()
            ->map(fn (Employee $employee) => $this->row('employees', $employee->id, $employee->name, 'Employee · '.trim(($employee->occupation ?? '').' · '.($employee->department ?? ''), ' ·'), '/employees/'.$employee->id, [
                'Employee No.' => $employee->emp_no,
                'Department' => $employee->department,
                'Position' => $employee->occupation,
                'Branch' => $employee->branch,
            ]))->all();
    }

    private function partners(User $user, string $like): array
    {
        if (! Access::allows($user, 'suppliers.view')) {
            return [];
        }

        return Supplier::query()
            ->where(fn (Builder $q) => $q->where('name', 'like', $like)->orWhere('supplier_no', 'like', $like)->orWhere('vat_number', 'like', $like)->orWhere('commercial_registration', 'like', $like))
            ->limit(self::EACH)->get()
            ->map(fn (Supplier $partner) => $this->row('partners', $partner->id, $partner->name, 'Business Partner · '.($partner->category ?: $partner->supplier_no), '/business-partners/'.$partner->id, [
                'Partner No.' => $partner->supplier_no,
                'Category' => $partner->category,
                'VAT No.' => $partner->vat_number,
                'Status' => $partner->status,
            ]))->all();
    }

    private function documents(User $user, string $like): array
    {
        if (! Access::allows($user, 'employeeDocuments.view')) {
            return [];
        }
        $query = EmployeeDocument::query()->with('employee')
            ->where(fn (Builder $q) => $q->where('type', 'like', $like)->orWhere('file_name', 'like', $like)->orWhere('document_number', 'like', $like));
        Access::restrict($query, $user);

        return $query->limit(self::EACH)->get()
            ->map(fn (EmployeeDocument $document) => $this->row('documents', $document->id, $document->type.($document->document_number ? ' – '.$document->document_number : ''), 'Document · '.$document->employee?->name, '/employees/'.$document->employee_id.'?section=documents', [
                'File' => $document->file_name,
                'Employee' => $document->employee?->name,
                'Expiry' => $document->expiry?->format('j M Y'),
                'Uploaded' => $document->uploaded_at?->format('j M Y'),
            ]))->all();
    }

    private function invoices(User $user, string $like): array
    {
        if (! Access::allows($user, 'finance.view')) {
            return [];
        }

        return ClientInvoice::query()->with('client')
            ->where(fn (Builder $q) => $q->where('invoice_no', 'like', $like)->orWhere('file_no', 'like', $like)->orWhere('description', 'like', $like))
            ->limit(self::EACH)->get()
            ->map(fn (ClientInvoice $invoice) => $this->row('finance', $invoice->id, 'Invoice '.$invoice->invoice_no, 'Finance · OMR '.number_format((float) $invoice->amount, 3), '/finance?search='.urlencode($invoice->invoice_no), [
                'Client' => $invoice->client?->name_en ?: $invoice->client?->name_ar,
                'File No.' => $invoice->file_no,
                'Amount' => 'OMR '.number_format((float) $invoice->amount, 3),
                'Date' => $invoice->invoice_date?->format('j M Y'),
            ]))->all();
    }

    private function tasks(User $user, string $like): array
    {
        $everyone = Access::allows($user, 'tasks.view');

        return Task::query()
            ->when(! $everyone, fn (Builder $q) => $q->where(fn (Builder $own) => $own->where('assignee_id', $user->id)->orWhere('created_by', $user->id)))
            ->where(fn (Builder $q) => $q->where('title', 'like', $like)->orWhere('file_no', 'like', $like))
            ->latest('id')->limit(self::EACH)->get()
            ->map(fn (Task $task) => $this->row('tasks', $task->id, $task->title, 'Task'.($task->due_on ? ' · Due '.$task->due_on->format('j M Y') : ''), '/profile/tasks?task='.$task->id, [
                'File No.' => $task->file_no,
                'Due' => $task->due_on?->format('j M Y'),
                'Priority' => ucfirst($task->priority),
                'Status' => ucfirst(str_replace('_', ' ', $task->status)),
            ]))->all();
    }

    private function appointments(User $user, string $like): array
    {
        return Appointment::query()->where('user_id', $user->id)
            ->where(fn (Builder $q) => $q->where('title', 'like', $like)->orWhere('file_no', 'like', $like)->orWhere('location', 'like', $like))
            ->latest('starts_at')->limit(self::EACH)->get()
            ->map(fn (Appointment $event) => $this->row('calendar', $event->id, $event->title, ucfirst($event->kind).' · '.$event->starts_at->format('j M Y, H:i'), '/calendar?date='.$event->starts_at->toDateString(), [
                'When' => $event->starts_at->format('j M Y, H:i').' – '.$event->ends_at->format('H:i'),
                'Where' => $event->location,
                'File No.' => $event->file_no,
            ]))->all();
    }

    private function messages(User $user, string $like): array
    {
        return Message::query()->with('sender')
            ->where(fn (Builder $q) => $q->where('recipient_id', $user->id)->orWhere('sender_id', $user->id))
            ->where(fn (Builder $q) => $q->where('subject', 'like', $like)->orWhere('body', 'like', $like)->orWhere('related_ref', 'like', $like))
            ->latest('id')->limit(self::EACH)->get()
            ->map(fn (Message $message) => $this->row('communications', $message->id, $message->subject ?: str($message->body)->limit(60)->toString(), 'Message · '.($message->sender?->name ?? $message->sender_label), '/inbox?message='.$message->id, [
                'From' => $message->sender?->name ?? $message->sender_label,
                'Channel' => ucfirst($message->channel),
                'Sent' => $message->created_at?->format('j M Y, H:i'),
            ]))->all();
    }

    private function row(string $category, int $id, ?string $title, string $subtitle, string $href, array $preview): array
    {
        return [
            'key' => $category.':'.$id,
            'category' => $category,
            'title' => $title ?: '—',
            'subtitle' => $subtitle,
            'href' => $href,
            // Empty fields are left out of the preview.
            'preview' => collect($preview)->filter(fn ($value) => filled($value))->map(fn ($value, $label) => ['label' => $label, 'value' => (string) $value])->values()->all(),
        ];
    }
}

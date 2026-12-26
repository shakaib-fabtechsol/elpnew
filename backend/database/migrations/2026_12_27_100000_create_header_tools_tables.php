<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The records behind the Global Header's tools (Global Header & Navigation
 * v2.0): the Timekeeper's work sessions and their amendments, the firm's
 * central tasks and follow-ups, time-specific appointments, and the Inbox's
 * correspondence. Each tool reads these originals; none keeps a copy.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A work session on a file. While running or paused it is a timer;
        // once saved it is a time entry. Paused periods are never counted:
        // `accumulated_seconds` holds the time worked so far, and
        // `resumed_at` the start of the stretch now running.
        Schema::create('time_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->nullable()->constrained()->nullOnDelete();
            $table->string('file_no', 60);
            $table->text('description')->nullable();
            $table->string('status', 12)->index(); // running | paused | saved | discarded
            $table->boolean('billable')->default(true);
            $table->boolean('focused')->default(false);
            $table->date('work_date');
            $table->timestamp('started_at');
            $table->timestamp('resumed_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->unsignedInteger('accumulated_seconds')->default(0);
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->timestamp('long_alerted_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'status']);
            $table->index('file_no');
        });

        // Every change to a saved entry: what it was, what it became, why,
        // when and by whom (section 2.3 F).
        Schema::create('time_entry_amendments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('time_entry_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedInteger('original_seconds');
            $table->unsignedInteger('amended_seconds');
            $table->json('before');
            $table->json('after');
            $table->string('reason', 500);
            $table->timestamp('created_at')->nullable();
        });

        // The firm's one list of tasks and follow-ups (section 2.5): what
        // Today, the header's popup and the Tasks page all read.
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->text('details')->nullable();
            $table->string('kind', 12)->default('task'); // task | follow_up
            $table->string('file_no', 60)->nullable()->index();
            $table->date('due_on')->nullable()->index();
            $table->time('due_time')->nullable();
            $table->string('priority', 8)->default('medium'); // high | medium | low
            $table->string('status', 12)->default('open'); // open | in_progress | completed
            $table->foreignId('assignee_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->index(['assignee_id', 'status']);
        });

        // A commitment at a set time (section 2.7): hearings, meetings and
        // appointments. Tasks without a time are never here.
        Schema::create('appointments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('kind', 12)->default('meeting'); // hearing | meeting | appointment
            $table->timestamp('starts_at')->index();
            $table->timestamp('ends_at');
            $table->string('location')->nullable();
            $table->string('method', 12)->default('in_person'); // in_person | online | phone
            $table->string('file_no', 60)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // The Inbox (section 2.6). Internal messages are written here; email
        // and WhatsApp land here once those accounts are connected, and
        // `external_id` keeps a synchronised message from arriving twice.
        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->string('channel', 10)->default('internal'); // internal | email | whatsapp
            $table->string('external_id', 190)->nullable()->unique();
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('sender_label')->nullable();
            $table->foreignId('recipient_id')->constrained('users')->cascadeOnDelete();
            $table->string('subject')->nullable();
            $table->text('body');
            $table->string('related_type', 20)->nullable(); // client | case | service
            $table->string('related_ref', 120)->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['recipient_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
        Schema::dropIfExists('appointments');
        Schema::dropIfExists('tasks');
        Schema::dropIfExists('time_entry_amendments');
        Schema::dropIfExists('time_entries');
    }
};

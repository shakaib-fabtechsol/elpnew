<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Takes away the temporary login the ai site was tested with, and its sessions. */
return new class extends Migration
{
    public function up(): void
    {
        $id = DB::table('users')->where('email', 'temporary-test@example.com')->value('id');

        if ($id === null) {
            return;
        }

        DB::table('personal_access_tokens')->where('tokenable_type', User::class)->where('tokenable_id', $id)->delete();
        DB::table('users')->where('id', $id)->delete();
    }

    public function down(): void
    {
        // Not brought back.
    }
};

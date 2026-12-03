<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * A temporary login for testing the ai site, removed straight afterwards by
 * a later migration. Only there: the folder is the ai site's own, so no
 * other copy of the system (main, a developer's, the tests) is given it.
 */
return new class extends Migration
{
    private const EMAIL = 'temporary-test@example.com';

    public function up(): void
    {
        if (! str_starts_with(base_path(), '/var/www/elpnew-ai/')) {
            return;
        }

        DB::table('users')->insertOrIgnore([
            'name' => 'Temporary Test',
            'email' => self::EMAIL,
            'password' => '$2y$12$mu2c6XbeoON7lNCjvGGsm.8TkYwSpyAwvIQvx7qtU30PXTJ5zkWsS',
            'role' => 'admin',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('users')->where('email', self::EMAIL)->delete();
    }
};

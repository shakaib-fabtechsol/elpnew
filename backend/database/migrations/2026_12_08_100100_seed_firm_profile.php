<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * The firm record and branches the app showed before they were kept on
     * the server, so the name in the header and the branches the other
     * screens offer (bank accounts name branches 1 to 3) stay as they were.
     * Only fills empty tables.
     */
    public function up(): void
    {
        $now = now();
        if (! DB::table('firm_profiles')->exists()) {
            DB::table('firm_profiles')->insert([
                'company_type' => 'Law Firm', 'name_en' => 'YANDS', 'trade_name' => 'Y&S Associates',
                'name_ar' => 'مكتب ياندس للمحاماة', 'moj_license_no' => 'MOJ-2010-0447', 'cr_number' => '1234567',
                'cr_expiry' => $now->copy()->addDays(120)->format('Y-m-d'),
                'address' => 'Building 214, Way 3009, Shatti Al Qurum, Muscat, Oman',
                'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        if (! DB::table('firm_branches')->exists()) {
            foreach ([
                [1, 'Muscat', 'مسقط', 'Muscat', '+968 2411 1111', 'muscat@company.com'],
                [2, 'Salalah', 'صلالة', 'Salalah', '+968 2329 2222', 'salalah@company.com'],
                [3, 'Sohar', 'صحار', 'Sohar', '+968 2684 3333', 'sohar@company.com'],
            ] as [$number, $name, $nameAr, $location, $phone, $email]) {
                DB::table('firm_branches')->insert([
                    'id' => $number, 'branch_number' => $number, 'name' => $name, 'name_ar' => $nameAr,
                    'location' => $location, 'phone' => $phone, 'email' => $email, 'active' => true,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        // Firm data: kept, or dropped with its tables.
    }
};

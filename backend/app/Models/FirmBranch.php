<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One of the offices the firm works from. Made inactive, never deleted: case files carry its number. */
class FirmBranch extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'branch_number' => 'integer',
            'active' => 'boolean',
        ];
    }

    /** The code its case file numbers start with (Part II 17): set in Numbering, else its branch number. */
    public function caseCode(): string
    {
        return (string) ($this->case_code ?: $this->branch_number);
    }
}

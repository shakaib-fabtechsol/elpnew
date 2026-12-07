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
}

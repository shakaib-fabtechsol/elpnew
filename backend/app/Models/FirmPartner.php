<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The firm's owner (a law firm) or one of its partners (a company), with their share. */
class FirmPartner extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'ownership_percent' => 'float',
            'active' => 'boolean',
        ];
    }
}

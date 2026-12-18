<?php

namespace App\Models;

use App\Models\Concerns\KeepsVersions;
use Illuminate\Database\Eloquent\Model;

/** A paper the firm was set up from. Kept on the private disk and served through the API only. */
class FirmDocument extends Model
{
    use KeepsVersions;

    /** The Documents step's cards. Every card but Other Documents holds one paper; a new one replaces it. */
    public const TYPES = ['logo', 'moa', 'cr', 'moj', 'chamber', 'tax', 'vat', 'other'];

    protected $guarded = ['id'];

    protected $hidden = ['file_path'];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'uploaded_at' => 'datetime',
        ];
    }
}

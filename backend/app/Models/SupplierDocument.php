<?php

namespace App\Models;

use App\Models\Concerns\KeepsVersions;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A paper on a business partner's file. Kept on the private disk and served through the API only. */
class SupplierDocument extends Model
{
    use KeepsVersions;

    protected $guarded = ['id'];

    protected $hidden = ['file_path'];

    protected function casts(): array
    {
        return [
            'expiry' => 'date:Y-m-d',
            'uploaded_at' => 'datetime',
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}

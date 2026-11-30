<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ApprovalSubstitution extends Model
{
    protected $table = 'approval_substitutions';

    protected $fillable = [
        'original_nik',
        'substitute_nik',
        'start_date',
        'end_date',
        'reason',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }

    // Pejabat yang digantikan
    public function originalUser()
    {
        return $this->belongsTo(User::class, 'original_nik', 'nik');
    }

    // Pengguna pengganti
    public function substituteUser()
    {
        return $this->belongsTo(User::class, 'substitute_nik', 'nik');
    }
}

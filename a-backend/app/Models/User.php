<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use App\Models\Role;
use App\Models\Admin;

#[Fillable([
    'name',
    'nik',
    'email',
    'role_id',
    'start_date',
    'end_date',
    'password',
])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }

    public function role()
    {
        return $this->belongsTo(Role::class);
    }

    public function admin()
    {
        return $this->hasOne(Admin::class, 'nik', 'nik');
    }

    public function masterApproval()
    {
        return $this->hasOne(MasterApproval::class, 'nik', 'nik');
    }

    public function createdVendors()
    {
        return $this->hasMany(Vendor::class, 'created_by');
    }

    public function vendorRequests()
    {
        return $this->hasMany(VendorRequest::class, 'requested_by_nik', 'nik');
    }

    public function isAdmin(): bool
    {
        $roleName = strtoupper(trim($this->role?->name ?? ''));

        if ($roleName === 'ADMIN') {
            return true;
        }

        if ($this->nik) {
            return Admin::where('nik', $this->nik)->exists();
        }

        return false;
    }
    public function requesterCategoryAccess()
    {
        return $this->hasMany(
            RequesterCategoryAccess::class,
            'nik',
            'nik'
        );
    }
}

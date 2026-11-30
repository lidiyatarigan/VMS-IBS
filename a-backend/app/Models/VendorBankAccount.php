<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorBankAccount extends Model
{
    protected $fillable = [
        'vendor_id',
        'vendor_request_id',
        'source_bank_account_id',
        'bank_name',
        'account_number',
        'account_name',
        'swift_code',
        'is_primary',
    ];

    protected $casts = [
        'is_primary' => 'boolean',
    ];

    public function vendor()
    {
        return $this->belongsTo(Vendor::class);
    }

    public function vendorRequest()
    {
        return $this->belongsTo(VendorRequest::class, 'vendor_request_id');
    }

    public function documents()
    {
        return $this->hasMany(
            VendorDocument::class,
            'bank_account_id'
        );
    }
    public function sourceBankAccount()
    {
        return $this->belongsTo(
            VendorBankAccount::class,
            'source_bank_account_id'
        );
    }
}

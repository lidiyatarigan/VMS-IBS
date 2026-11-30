
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn(
            'vendor_bank_accounts',
            'source_bank_account_id'
        )) {
            Schema::table('vendor_bank_accounts', function (Blueprint $table) {
                $table->unsignedBigInteger('source_bank_account_id')
                    ->nullable()
                    ->after('vendor_request_id');

                $table->foreign('source_bank_account_id')
                    ->references('id')
                    ->on('vendor_bank_accounts')
                    ->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn(
            'vendor_bank_accounts',
            'source_bank_account_id'
        )) {
            Schema::table('vendor_bank_accounts', function (Blueprint $table) {
                $table->dropForeign(['source_bank_account_id']);
                $table->dropColumn('source_bank_account_id');
            });
        }
    }
};

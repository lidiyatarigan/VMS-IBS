<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_bank_accounts', function (Blueprint $table) {
            $table->foreign('vendor_request_id')
                ->references('id')
                ->on('vendor_requests')
                ->nullOnDelete();
        });

        Schema::table('vendor_documents', function (Blueprint $table) {
            $table->foreign('vendor_request_id')
                ->references('id')
                ->on('vendor_requests')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('vendor_documents', function (Blueprint $table) {
            $table->dropForeign(['vendor_request_id']);
        });

        Schema::table('vendor_bank_accounts', function (Blueprint $table) {
            $table->dropForeign(['vendor_request_id']);
        });
    }
};

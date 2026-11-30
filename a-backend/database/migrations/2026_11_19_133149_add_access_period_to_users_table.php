
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Periode akses pengguna
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();

            // Hapus index dari kolom yang akan dihapus
            $table->dropIndex('users_is_active_role_id_index');
            $table->dropIndex('users_substitute_nik_index');

            // Hapus kolom yang tidak digunakan
            $table->dropColumn([
                'division',
                'department',
                'position',
                'depthead',
                'divhead',
                'director',
                'is_active',
                'substitute_nik',
            ]);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Kembalikan kolom lama jika rollback
            $table->string('division', 100)->nullable();
            $table->string('department', 100)->nullable();
            $table->string('position', 100)->nullable();
            $table->string('depthead', 100)->nullable();
            $table->string('divhead', 100)->nullable();
            $table->string('director', 100)->nullable();
            $table->boolean('is_active')->default(true);
            $table->string('substitute_nik', 50)->nullable();

            $table->index(['is_active', 'role_id']);
            $table->index('substitute_nik');

            $table->dropColumn(['start_date', 'end_date']);
        });
    }
};

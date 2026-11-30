
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('approval_substitutions', function (Blueprint $table) {
            $table->id();

            // Pejabat yang digantikan
            $table->string('original_nik', 50)->index();

            // Pengguna yang menjadi pengganti
            $table->string('substitute_nik', 50)->index();

            // Periode delegasi
            $table->date('start_date');
            $table->date('end_date');

            // Alasan penunjukan pengganti
            $table->string('reason', 255);

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('approval_substitutions');
    }
};

<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PaymentTermSeeder extends Seeder
{
    public function run(): void
    {
        $paymentTerms = [
            ['code' => 'AP00', 'name' => 'AP-Due Net Immediately'],
            ['code' => 'AP01', 'name' => 'AP-Due Net in 7 days'],
            ['code' => 'AP02', 'name' => 'AP-Due Net 14 days'],
            ['code' => 'AP03', 'name' => 'AP-Due Net 21 days'],
            ['code' => 'AP04', 'name' => 'AP-Due Net 30 days'],
            ['code' => 'AP05', 'name' => 'AP-Due Net 60 days'],
        ];

        foreach ($paymentTerms as $term) {
            DB::table('payment_terms')->updateOrInsert(
                ['code' => $term['code']],
                [
                    'name' => $term['name'],
                    'start_date' => '2026-01-01',
                    'end_date' => null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );
        }

        // Pertahankan opsi Other dengan code NULL
        DB::table('payment_terms')->updateOrInsert(
            [
                'code' => null,
                'name' => 'Other',
            ],
            [
                'start_date' => '2026-01-01',
                'end_date' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]
        );
    }
}

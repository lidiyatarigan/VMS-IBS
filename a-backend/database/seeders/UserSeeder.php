<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use App\Models\User;
use App\Models\Role;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        $password = Hash::make('password');

        $users = [
            // =========================================================
            // 1. AKUN TESTING UTAMA IBS (@ibs.test) - SCM & BACK OFFICE
            // =========================================================
            [
                'name' => 'Admin Testing IBS',
                'nik' => '90000000',
                'email' => 'admin@ibs.test',
                'role' => 'ADMIN',
                'division' => 'IT',
                'department' => 'Enterprise System',
                'position' => 'Senior System Administrator',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Dwi Handayani, S.T. (Asisten Kadiv SCM)',
                'nik' => '90000006',
                'email' => 'test.asisten@ibs.test',
                'role' => 'ASISTEN_KADIV',
                'division' => 'SCM',
                'department' => 'Procurement & Vendor Management',
                'position' => 'Assistant Head of SCM / VM Verifikator',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Hendro Prasetyo, S.T. (Kadiv SCM)',
                'nik' => '90000001',
                'email' => 'test.kadiv@ibs.test',
                'role' => 'KADIV',
                'division' => 'SCM',
                'department' => 'Supply Chain Management',
                'position' => 'Head of SCM Division',
                'is_active' => true,
                'substitute_nik' => '90000006', // Pengganti cuti: Asisten Kadiv SCM
            ],
            [
                'name' => 'Bambang Sudarsono, S.E., Ak. (Accounting Lead)',
                'nik' => '90000002',
                'email' => 'test.accounting@ibs.test',
                'role' => 'ACCOUNTING',
                'division' => 'Finance & Accounting',
                'department' => 'Financial Accounting',
                'position' => 'Senior Accounting Lead',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Citra Anggraini, S.E. (Tax Specialist)',
                'nik' => '90000003',
                'email' => 'test.tax@ibs.test',
                'role' => 'TAX',
                'division' => 'Finance & Accounting',
                'department' => 'Corporate Tax',
                'position' => 'Corporate Tax Specialist',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Rizky Pratama, M.Kom. (SAP Consultant)',
                'nik' => '90000004',
                'email' => 'test.sap@ibs.test',
                'role' => 'SAP',
                'division' => 'IT & Enterprise Architecture',
                'department' => 'SAP ERP COE',
                'position' => 'Lead SAP MM/FI Consultant',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Fajar Nugraha (Staff Requester SCM)',
                'nik' => '90000007',
                'email' => 'test.requester@ibs.test',
                'role' => 'REQUESTER',
                'division' => 'SCM',
                'department' => 'Procurement Operations',
                'position' => 'Procurement Specialist',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Bayu Setiawan (Staff Procurement)',
                'nik' => '20268888',
                'email' => 'procurement@ibs.test',
                'role' => 'PROCUREMENT',
                'division' => 'SCM',
                'department' => 'Strategic Sourcing',
                'position' => 'Sourcing Officer',
                'is_active' => true,
                'substitute_nik' => null,
            ],

            // =========================================================
            // 2. AKUN TESTING IBS (@ibs.test) - DIVISI BR (BUSINESS REP)
            // =========================================================
            [
                'name' => 'Irfan Hakim, S.T. (Asisten Kadiv BR)',
                'nik' => '90000016',
                'email' => 'test.asisten.br@ibs.test',
                'role' => 'ASISTEN_KADIV',
                'division' => 'BR',
                'department' => 'Land Acquisition & Permit',
                'position' => 'Assistant Head of BR / BR Verifikator',
                'is_active' => true,
                'substitute_nik' => null,
            ],
            [
                'name' => 'Suryono Hadi, M.M. (Kadiv BR)',
                'nik' => '90000011',
                'email' => 'test.kadiv.br@ibs.test',
                'role' => 'KADIV',
                'division' => 'BR',
                'department' => 'Business Representative',
                'position' => 'Head of BR Division',
                'is_active' => true,
                'substitute_nik' => '90000016', // Pengganti cuti: Asisten Kadiv BR
            ],
            [
                'name' => 'Dimas Anggara (Staff Requester BR)',
                'nik' => '90000017',
                'email' => 'test.requester.br@ibs.test',
                'role' => 'REQUESTER',
                'division' => 'BR',
                'department' => 'Site Acquisition & Permit Operations',
                'position' => 'Land Acquisition Specialist',
                'is_active' => true,
                'substitute_nik' => null,
            ],
        ];

        foreach ($users as $userData) {
            $roleName = $userData['role'];
            unset($userData['role']);

            $role = Role::where('name', $roleName)->first();

            User::updateOrCreate(
                ['email' => $userData['email']],
                array_merge($userData, [
                    'password' => $password,
                    'role_id' => $role?->id,
                ])
            );
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Str;

class UserManagementController extends Controller
{
    /**
     * Mengambil seluruh data user beserta role.
     */
    public function index()
    {
        $users = User::with('role')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $users,
        ]);
    }

    /**
     * Mengambil detail user.
     */
    public function show($id)
    {
        $user = User::with([
            'role',
            'requesterCategoryAccess',
        ])->findOrFail($id);

        return response()->json([
            'data' => $user,
        ]);
    }

    /**
     * Menambahkan user baru.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:255',
            ],
            'nik' => [
                'required',
                'string',
                'max:50',
                'unique:users,nik',
            ],
            'email' => [
                'required',
                'email',
                'max:255',
                'unique:users,email',
            ],
            'role_id' => [
                'required',
                'exists:roles,id',
            ],
            'start_date' => [
                'required',
                'date',
            ],
            'end_date' => [
                'nullable',
                'date',
                'after_or_equal:start_date',
            ],
            'categories' => [
                'sometimes',
                'array',
            ],
            'categories.*' => [
                'string',
                'distinct',
                Rule::in(['SCM', 'BR']),
            ],
        ]);

        // Periksa nama role yang dipilih.
        $role = Role::findOrFail($validated['role_id']);

        $isRequester = strtoupper(trim($role->name)) === 'REQUESTER';

        // REQUESTER wajib memiliki minimal satu kategori.
        if ($isRequester && empty($validated['categories'])) {
            throw ValidationException::withMessages([
                'categories' => [
                    'Pilih minimal satu kategori untuk REQUESTER, yaitu SCM atau BR.',
                ],
            ]);
        }

        // Role selain REQUESTER tidak boleh memiliki kategori requester.
        if (!$isRequester && !empty($validated['categories'])) {
            throw ValidationException::withMessages([
                'categories' => [
                    'Kategori SCM/BR hanya dapat diberikan kepada REQUESTER.',
                ],
            ]);
        }

        $user = DB::transaction(function () use ($validated, $isRequester) {

            // Simpan identitas dan hak akses user.
            $user = User::create([
                'name' => $validated['name'],
                'nik' => $validated['nik'],
                'email' => $validated['email'],
                'password' => Str::random(64),
                'role_id' => $validated['role_id'],
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'] ?? null,
            ]);

            // Simpan kategori jika role adalah REQUESTER.
            if ($isRequester) {
                $categoryData = [];

                foreach ($validated['categories'] as $category) {
                    $categoryData[] = [
                        'category_type' => $category,
                        'start_date' => $validated['start_date'],
                        'end_date' => $validated['end_date'] ?? null,
                    ];
                }

                $user->requesterCategoryAccess()->createMany(
                    $categoryData
                );
            }

            return $user;
        });

        return response()->json([
            'message' => 'Pengguna berhasil ditambahkan.',
            'data' => $user->load([
                'role',
                'requesterCategoryAccess',
            ]),
        ], 201);
    }

    /**
     * Memperbarui role dan periode akses user.
     */
   
/**
 * Memperbarui role, kategori, dan periode akses user.
 */
public function update(Request $request, $id)
{
    $user = User::findOrFail($id);

    $validated = $request->validate([
        'role_id' => [
            'required',
            'exists:roles,id',
        ],
        'start_date' => [
            'required',
            'date',
        ],
        'end_date' => [
            'nullable',
            'date',
            'after_or_equal:start_date',
        ],
        'categories' => [
            'sometimes',
            'array',
        ],
        'categories.*' => [
            'string',
            'distinct',
            Rule::in(['SCM', 'BR']),
        ],
    ]);

    // Periksa role yang dipilih.
    $role = Role::findOrFail($validated['role_id']);

    $isRequester = strtoupper(trim($role->name)) === 'REQUESTER';

    // REQUESTER wajib memiliki minimal satu kategori.
    if ($isRequester && empty($validated['categories'])) {
        throw ValidationException::withMessages([
            'categories' => [
                'Pilih minimal satu kategori SCM atau BR untuk REQUESTER.',
            ],
        ]);
    }

    // Role selain REQUESTER tidak boleh memiliki kategori.
    if (!$isRequester && !empty($validated['categories'])) {
        throw ValidationException::withMessages([
            'categories' => [
                'Kategori SCM/BR hanya dapat diberikan kepada REQUESTER.',
            ],
        ]);
    }

    $user = DB::transaction(function () use (
        $user,
        $validated,
        $isRequester
    ) {
        // Perbarui role dan periode akses.
        $user->update([
            'role_id' => $validated['role_id'],
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'] ?? null,
        ]);

        // Hapus kategori lama.
        $user->requesterCategoryAccess()->delete();

        // Simpan kategori baru jika role adalah REQUESTER.
        if ($isRequester) {
            $categoryData = [];

            foreach ($validated['categories'] as $category) {
                $categoryData[] = [
                    'category_type' => $category,
                    'start_date' => $validated['start_date'],
                    'end_date' => $validated['end_date'] ?? null,
                ];
            }

            $user->requesterCategoryAccess()->createMany(
                $categoryData
            );
        }

        return $user;
    });

    return response()->json([
        'message' => 'Data pengguna berhasil diperbarui.',
        'data' => $user->load([
            'role',
            'requesterCategoryAccess',
        ]),
    ]);
}


    /**
     * Memperbarui role user.
     */
    public function updateRole(Request $request, $id)
    {
        $request->validate([
            'role_id' => 'required|exists:roles,id',
        ]);

        $user = User::findOrFail($id);
        $user->role_id = $request->role_id;
        $user->save();

        return response()->json([
            'message' => 'Role pengguna berhasil diperbarui.',
            'data' => $user->load('role'),
        ]);
    }
}

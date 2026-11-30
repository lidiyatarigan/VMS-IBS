<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\ApprovalSubstitution;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ApprovalSubstitutionController extends Controller
{
    /**
     * Menampilkan seluruh data delegasi approval.
     */
    public function index()
    {
        $substitutions = ApprovalSubstitution::with([
            'originalUser',
            'substituteUser',
        ])
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'message' => 'Data delegasi approval berhasil diambil.',
            'data' => $substitutions,
        ]);
    }

    /**
     * Menambahkan delegasi approval baru.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'original_nik' => [
                'required',
                'string',
                'exists:users,nik',
            ],
            'substitute_nik' => [
                'required',
                'string',
                'different:original_nik',
                'exists:users,nik',
            ],
            'start_date' => [
                'required',
                'date',
            ],
            'end_date' => [
                'required',
                'date',
                'after_or_equal:start_date',
            ],
            'reason' => [
                'required',
                'string',
                'max:255',
            ],
        ]);

        // Pastikan pejabat asli memiliki konfigurasi approval.
        $originalHasApproval = DB::table('master_approval_layer')
            ->where('nik', $validated['original_nik'])
            ->where('type', 'Approval')
            ->whereDate('start_date', '<=', $validated['end_date'])
            ->where(function ($query) use ($validated) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $validated['start_date']);
            })
            ->exists();

        if (!$originalHasApproval) {
            throw ValidationException::withMessages([
                'original_nik' => [
                    'Pejabat yang dipilih tidak memiliki konfigurasi approval pada periode tersebut.',
                ],
            ]);
        }

        // Cegah delegasi pejabat yang bertabrakan.
        $hasConflict = ApprovalSubstitution::where(
            'original_nik',
            $validated['original_nik']
        )
            ->whereDate('start_date', '<=', $validated['end_date'])
            ->whereDate('end_date', '>=', $validated['start_date'])
            ->exists();

        if ($hasConflict) {
            throw ValidationException::withMessages([
                'original_nik' => [
                    'Pejabat tersebut sudah memiliki delegasi pada periode yang bertabrakan.',
                ],
            ]);
        }

        $substitution = ApprovalSubstitution::create($validated);

        return response()->json([
            'message' => 'Delegasi approval berhasil ditambahkan.',
            'data' => $substitution->load([
                'originalUser',
                'substituteUser',
            ]),
        ], 201);
    }
}

<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::get('api/vms/verify-vendor/{token}', function ($token) {
    return redirect(
        rtrim(env('FRONTEND_URL'), '/')
        . '/api/vms/verify-vendor/'
        . rawurlencode($token)
    );
})->name('verify-vendor.page');
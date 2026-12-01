<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::get('/verify-vendor/{token}', function ($token) {
    return redirect(
        rtrim(env('FRONTEND_URL'), '/')
        . '/verify-vendor/'
        . rawurlencode($token)
    );
})->name('verify-vendor.page');
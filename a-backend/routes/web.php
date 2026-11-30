<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::get('/verify-vendor/{token}', function ($token) {
    return redirect(
        rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/')
        . '/verify-vendor/'
        . rawurlencode($token)
    );
})->name('verify-vendor.page');
<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],
    'hris' => [
    'api_url' => env('HRIS_API_URL'),
    'basic_username' => env('HRIS_BASIC_USERNAME'),
    'basic_password' => env('HRIS_BASIC_PASSWORD'),

    'employee_url' => env('HRIS_EMPLOYEE_URL'),
    'ibsw_key' => env('HRIS_IBSW_KEY'),

    'proxy' => env('HRIS_PROXY'),
],

    'email_service' => [
        'username' => env('USER_EMAIL_API_AUTH'),
        'password' => env('PASS_EMAIL_API_AUTH'),
        'endpoint' => env('ENDPOINT_API_POST_EMAIL'),
    ],

    'vms_email' => 
    [
        // 'enabled' => env('VMS_EMAIL_ENABLED', true),
        'test_mode' => env('VMS_EMAIL_TEST_MODE', false),
        'test_recipient' => env('VMS_EMAIL_TEST_RECIPIENT'),
    ],

];

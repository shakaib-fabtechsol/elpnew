<?php

/*
 * Part VI 21.5: passwords are kept with Argon2id - salted, one-way and slow
 * to guess. Accounts whose password was kept with bcrypt before this are
 * moved to Argon2id the next time they sign in (AuthController::login), so
 * an older hash is still accepted until then ('verify' => false).
 */
return [

    'driver' => env('HASH_DRIVER', 'argon2id'),

    'bcrypt' => [
        'rounds' => env('BCRYPT_ROUNDS', 12),
        'verify' => false,
        'limit' => env('BCRYPT_LIMIT', null),
    ],

    // OWASP's recommended Argon2id settings start at 19 MiB, 2 passes; these are above them.
    'argon' => [
        'memory' => (int) env('ARGON_MEMORY', 65536),
        'threads' => (int) env('ARGON_THREADS', 1),
        'time' => (int) env('ARGON_TIME', 3),
        'verify' => false,
    ],

    'rehash_on_login' => true,

];

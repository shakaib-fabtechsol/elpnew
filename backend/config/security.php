<?php

return [

    /*
     * Part VI 21.5: whether a password in use is checked against known data
     * breaches at sign-in (a breached one has to be changed). On by default;
     * a development copy whose demo accounts use "password" may turn it off.
     * New passwords are always checked.
     */
    'breach_check_at_sign_in' => (bool) env('PASSWORD_BREACH_CHECK_AT_SIGN_IN', true),

];

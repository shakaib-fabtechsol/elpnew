<?php

return [
    /*
     * After how long a running timer counts as unusually long and its owner is
     * told (Global Header 2.3 F). The specification leaves the figure open
     * (section 13); four hours until the client sets it.
     */
    'long_running_hours' => (float) env('TIMEKEEPER_LONG_RUNNING_HOURS', 4),
];

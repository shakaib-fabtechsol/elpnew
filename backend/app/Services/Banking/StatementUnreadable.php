<?php

namespace App\Services\Banking;

use RuntimeException;

/** A statement file that could not be read; the message is shown to the person importing it. */
class StatementUnreadable extends RuntimeException {}

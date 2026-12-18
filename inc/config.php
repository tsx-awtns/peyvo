<?php
// SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

// Eigene Einstellungen gehören in inc/config.local.php (wird bei Updates nicht überschrieben).
if (is_file(__DIR__ . '/config.local.php')) {
    require __DIR__ . '/config.local.php';
}

const APP_NAME    = 'Peyvo';
const APP_TAGLINE = 'Vokabeln lernen aus deinen eigenen Listen';
const APP_VERSION = '3.2.0';

defined('DATA_DIR')     || define('DATA_DIR', __DIR__ . '/../data');
defined('APP_REPO')     || define('APP_REPO', 'https://github.com/tsx-awtns/peyvo');
defined('MAX_PROJECTS') || define('MAX_PROJECTS', 100);
defined('MAX_WORDS')    || define('MAX_WORDS', 5000);
defined('MAX_LISTS')    || define('MAX_LISTS', 200);
defined('MAX_FIELD')    || define('MAX_FIELD', 300);
defined('MAX_BODY')     || define('MAX_BODY', 3000000);

<?php

// Ensure Symfony/Laravel sees root "/" instead of stripping "/api" from /api/* routes on Vercel.
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['PHP_SELF'] = '/index.php';
if (isset($_SERVER['ORIG_SCRIPT_NAME'])) {
    $_SERVER['ORIG_SCRIPT_NAME'] = '/index.php';
}

if (PHP_OS_FAMILY !== 'Windows') {
    $tmpDirs = ['/tmp/views', '/tmp/cache', '/tmp/sessions'];
    foreach ($tmpDirs as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

require __DIR__ . '/../public/index.php';
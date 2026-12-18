<?php
// SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

require __DIR__ . '/inc/bootstrap.php';

send_security_headers();
header('Cache-Control: no-store');
ensure_data_dir();
client_secret();

$pid = isset($_GET['p']) ? (string)$_GET['p'] : '';

if ($pid !== '') {
    if (!valid_project_id($pid) || !project_meta($pid)) {
        fail_page(404, 'Dieses Projekt gibt es nicht (mehr).');
    }
    if (!project_owned($pid)) {
        fail_page(403, 'Dieses Projekt gehört zu einem anderen Gerät. Nur das Gerät, das es erstellt hat, kann es öffnen. '
            . 'Wenn es dein Projekt ist: Öffne auf dem anderen Gerät „Geräte verbinden“ und gib den Code hier ein.');
    }
    $project = project_summary($pid);
    $vocab   = project_vocab($pid);
    $view    = 'trainer';
} else {
    $view = 'home';
}

$jsonFlags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f5f4f0">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="robots" content="noindex, nofollow">
<title><?= $view === 'trainer' ? e($project['name']) . ' – ' : '' ?><?= e(APP_NAME) ?></title>
<meta name="application-name" content="<?= e(APP_NAME) ?>">
<meta name="apple-mobile-web-app-title" content="<?= e(APP_NAME) ?>">
<meta name="description" content="<?= e(APP_NAME . ' – ' . APP_TAGLINE) ?>">
<link rel="icon" type="image/svg+xml" href="<?= e(asset('favicon.svg')) ?>">
<link rel="icon" type="image/png" sizes="32x32" href="<?= e(asset('icons/favicon-32.png')) ?>">
<link rel="apple-touch-icon" href="<?= e(asset('icons/apple-touch-icon.png')) ?>">
<link rel="manifest" href="assets/manifest.json">
<link rel="stylesheet" href="<?= e(asset('app.css')) ?>">
</head>
<body class="view-<?= e($view) ?>">

<?php if (!data_writable()): ?>
  <div class="warnbar">Der Server darf im Ordner <b>data</b> nicht schreiben – Projekte können nicht gespeichert werden. Bitte Rechte auf 775 setzen.</div>
<?php endif; ?>

<?php require __DIR__ . '/inc/views/' . $view . '.php'; ?>

<div class="toast" id="toast" role="status"></div>

<script>
window.APP = <?= json_encode([
    'name'    => APP_NAME,
    'base'    => base_path(),
    'langs'   => languages_for_js(),
    'version' => APP_VERSION,
    'project' => $view === 'trainer' ? $project : null,
    'vocab'   => $view === 'trainer' ? $vocab : null,
], $jsonFlags) ?>;
</script>
<script src="<?= e(asset('common.js')) ?>"></script>
<?php if ($view === 'trainer'): ?>
<script src="<?= e(asset('vendor/jszip.min.js')) ?>" defer></script>
<script src="<?= e(asset('import.js')) ?>" defer></script>
<script src="<?= e(asset('trainer.js')) ?>" defer></script>
<?php else: ?>
<script src="<?= e(asset('home.js')) ?>" defer></script>
<?php endif; ?>
</body>
</html>

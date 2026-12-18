<?php
// SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

require __DIR__ . '/inc/bootstrap.php';

send_security_headers();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

ensure_data_dir();

function out($data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function err(string $msg, int $code = 400): void
{
    out(['ok' => false, 'error' => $msg], $code);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['a'] ?? '');

$in = [];
if ($method === 'POST') {
    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
    if ($site !== '' && $site !== 'same-origin' && $site !== 'none') {
        err('Anfrage von fremder Seite blockiert.', 403);
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $host = parse_url($origin, PHP_URL_HOST);
        $self = preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? ''));
        if (!is_string($host) || strcasecmp($host, $self) !== 0) {
            err('Anfrage von fremder Seite blockiert.', 403);
        }
    }
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > MAX_BODY) {
        err('Die Daten sind zu groß.', 413);
    }
    $raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    $in = json_decode((string)$raw, true);
    if (!is_array($in)) {
        err('Ungültige Daten.');
    }
} elseif ($method !== 'GET') {
    err('Methode nicht erlaubt.', 405);
}

function need_post(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        err('Bitte POST verwenden.', 405);
    }
}

function need_writable(): void
{
    if (!data_writable()) {
        err('Der Server darf im Ordner „data“ nicht schreiben. Bitte Rechte prüfen (chmod 775).', 500);
    }
}

function own_project($id): string
{
    if (!valid_project_id($id)) {
        err('Projekt nicht gefunden.', 404);
    }
    if (!project_owned($id)) {
        err('Kein Zugriff auf dieses Projekt.', 403);
    }
    return $id;
}

function clean_word($w, array $validLists): ?array
{
    if (!is_array($w)) {
        return null;
    }
    $en = clean_text($w['en'] ?? '');
    $de = clean_text($w['de'] ?? '');
    if ($en === '' || $de === '') {
        return null;
    }
    $id = (isset($w['id']) && is_string($w['id']) && preg_match('/^[a-f0-9]{10}$/', $w['id'])) ? $w['id'] : rand_id();
    $list = (isset($w['list']) && is_string($w['list']) && isset($validLists[$w['list']])) ? $w['list'] : '';
    return [
        'id'   => $id,
        'en'   => $en,
        'de'   => $de,
        'grp'  => clean_text($w['grp'] ?? '', 120),
        'ipa'  => clean_text($w['ipa'] ?? '', 80),
        'list' => $list,
    ];
}

function save_vocab(string $id, array $lists, array $words): array
{
    $vocab = ['lists' => array_values($lists), 'words' => array_values($words)];
    if (!json_write(project_dir($id) . '/vocab.php', $vocab)) {
        err('Speichern fehlgeschlagen.', 500);
    }
    project_touch($id);
    return $vocab;
}

function create_project(string $name, bool $sample, string $langA = 'en', string $langB = 'de'): array
{
    $ids = client_projects();
    if (count($ids) >= MAX_PROJECTS) {
        err('Du hast die maximale Anzahl an Projekten erreicht.');
    }
    do {
        $id = rand_id(8);
    } while (is_dir(project_dir($id)));

    if (!@mkdir(project_dir($id), 0775, true)) {
        err('Projekt konnte nicht angelegt werden.', 500);
    }
    $now = time();
    json_write(project_dir($id) . '/meta.php', [
        'id' => $id, 'name' => $name, 'owner' => client_hash(), 'created' => $now, 'updated' => $now,
        'langA' => $langA, 'langB' => $langB,
    ]);

    $lists = [];
    $words = [];
    if ($sample) {
        foreach (require __DIR__ . '/inc/sample.php' as $listName => $rows) {
            $lid = rand_id(4);
            $lists[] = ['id' => $lid, 'name' => $listName, 'created' => $now, 'source' => 'Beispiel'];
            foreach ($rows as $r) {
                $words[] = ['id' => rand_id(), 'en' => $r[0], 'de' => $r[1], 'grp' => $r[2], 'ipa' => $r[3] ?? '', 'list' => $lid];
            }
        }
    }
    json_write(project_dir($id) . '/vocab.php', ['lists' => $lists, 'words' => $words]);
    json_write(project_dir($id) . '/progress.php', new stdClass());

    $ids[] = $id;
    client_projects_save($ids);
    return project_summary($id);
}

switch ($action) {

    case 'projects':
        $list = [];
        foreach (client_projects() as $pid) {
            if (project_owned($pid) && ($s = project_summary($pid))) {
                $list[] = $s;
            }
        }
        usort($list, function ($a, $b) { return $b['updated'] <=> $a['updated']; });
        out(['ok' => true, 'projects' => $list, 'writable' => data_writable()]);

    case 'create':
        need_post();
        need_writable();
        $name = clean_text($in['name'] ?? '', 80);
        if ($name === '') {
            err('Bitte gib einen Namen ein.');
        }
        $sample = !empty($in['sample']);
        $la = valid_lang($in['langA'] ?? null) ? $in['langA'] : 'en';
        $lb = valid_lang($in['langB'] ?? null) ? $in['langB'] : 'de';
        if ($la === $lb) {
            err('Bitte zwei verschiedene Sprachen wählen.');
        }
        out(['ok' => true, 'project' => create_project($name, $sample, $sample ? 'en' : $la, $sample ? 'de' : $lb)]);

    case 'rename':
    case 'settings':
        need_post();
        $id = own_project($in['p'] ?? '');
        $name = clean_text($in['name'] ?? '', 80);
        if ($name === '') {
            err('Bitte gib einen Namen ein.');
        }
        $la = $in['langA'] ?? null;
        $lb = $in['langB'] ?? null;
        if (($la !== null && !valid_lang($la)) || ($lb !== null && !valid_lang($lb)) || ($la !== null && $la === $lb)) {
            err('Ungültige Sprachen.');
        }
        with_lock(project_dir($id), function () use ($id, $name, $la, $lb) {
            $meta = project_meta($id);
            $meta['name'] = $name;
            if ($la !== null) { $meta['langA'] = $la; }
            if ($lb !== null) { $meta['langB'] = $lb; }
            $meta['updated'] = time();
            json_write(project_dir($id) . '/meta.php', $meta);
        });
        out(['ok' => true, 'project' => project_summary($id)]);

    case 'delete':
        need_post();
        $id = own_project($in['p'] ?? '');
        rrmdir(project_dir($id));
        client_projects_save(array_diff(client_projects(), [$id]));
        out(['ok' => true]);

    case 'project':
        $id = own_project($_GET['p'] ?? '');
        out(['ok' => true, 'project' => project_summary($id), 'vocab' => project_vocab($id)]);

    case 'import':
        need_post();
        need_writable();
        $id = own_project($in['p'] ?? '');
        $listName = clean_text($in['list'] ?? '', 120) ?: 'Import ' . date('d.m.Y');
        $source = clean_text($in['source'] ?? '', 160);
        $hash = (isset($in['hash']) && is_string($in['hash']) && preg_match('/^[a-f0-9]{64}$/', $in['hash'])) ? $in['hash'] : '';
        $target = (isset($in['target']) && is_string($in['target'])) ? $in['target'] : '';
        $incoming = is_array($in['words'] ?? null) ? $in['words'] : [];
        $vocab = with_lock(project_dir($id), function () use ($id, $listName, $source, $hash, $target, $incoming) {
            $v = project_vocab($id);
            $existing = null;
            foreach ($v['lists'] as $i => $l) {
                if ($target !== '' && $l['id'] === $target) {
                    $existing = $i;
                }
            }
            if ($existing === null && count($v['lists']) >= MAX_LISTS) {
                err('Zu viele Listen in diesem Projekt.');
            }
            $lid = $existing !== null ? $v['lists'][$existing]['id'] : rand_id(4);
            $valid = [$lid => true];
            $added = 0;
            $skipped = 0;
            $seen = [];
            foreach ($v['words'] as $w) {
                $seen[vocab_key($w['en'], $w['de'])] = true;
            }
            foreach ($incoming as $w) {
                if (count($v['words']) >= MAX_WORDS) {
                    break;
                }
                $w = is_array($w) ? $w : [];
                unset($w['id']);
                $w['list'] = $lid;
                $c = clean_word($w, $valid);
                if (!$c) {
                    continue;
                }
                $key = vocab_key($c['en'], $c['de']);
                if (isset($seen[$key])) {
                    $skipped++;
                    continue;
                }
                $seen[$key] = true;
                $v['words'][] = $c;
                $added++;
            }
            if ($added === 0) {
                err($skipped ? 'Alle diese Vokabeln sind schon im Projekt.' : 'Es wurden keine Vokabeln gefunden.');
            }
            if ($existing !== null) {
                if ($hash !== '') {
                    $h = $v['lists'][$existing]['hashes'] ?? [];
                    $h[] = $hash;
                    $v['lists'][$existing]['hashes'] = array_values(array_unique(array_slice($h, -20)));
                }
            } else {
                $v['lists'][] = ['id' => $lid, 'name' => $listName, 'created' => time(), 'source' => $source, 'hashes' => $hash ? [$hash] : []];
            }
            $saved = save_vocab($id, $v['lists'], $v['words']);
            return ['vocab' => $saved, 'added' => $added, 'skipped' => $skipped, 'list' => $lid];
        });
        out(['ok' => true, 'vocab' => $vocab['vocab'], 'added' => $vocab['added'], 'skipped' => $vocab['skipped'], 'list' => $vocab['list']]);

    case 'save':
        need_post();
        need_writable();
        $id = own_project($in['p'] ?? '');
        $inLists = is_array($in['lists'] ?? null) ? $in['lists'] : [];
        $inWords = is_array($in['words'] ?? null) ? $in['words'] : [];
        $vocab = with_lock(project_dir($id), function () use ($id, $inLists, $inWords) {
            $old = project_vocab($id);
            $oldLists = [];
            foreach ($old['lists'] as $l) {
                $oldLists[$l['id']] = $l;
            }
            $lists = [];
            $valid = [];
            foreach ($inLists as $l) {
                if (!is_array($l) || !isset($l['id'], $oldLists[$l['id']])) {
                    continue;
                }
                $name = clean_text($l['name'] ?? '', 120) ?: $oldLists[$l['id']]['name'];
                $lists[] = array_merge($oldLists[$l['id']], ['name' => $name]);
                $valid[$l['id']] = true;
            }
            $words = [];
            $ids = [];
            foreach (array_slice($inWords, 0, MAX_WORDS) as $w) {
                $c = clean_word($w, $valid);
                if ($c && !isset($ids[$c['id']]) && ($c['list'] !== '' || !$valid)) {
                    $ids[$c['id']] = true;
                    $words[] = $c;
                }
            }
            return save_vocab($id, $lists, $words);
        });
        out(['ok' => true, 'vocab' => $vocab]);

    case 'progress':
        $id = own_project($method === 'POST' ? ($in['p'] ?? '') : ($_GET['p'] ?? ''));
        $file = project_dir($id) . '/progress.php';
        if ($method === 'GET') {
            out(['ok' => true, 'stats' => (object)json_read($file, [])]);
        }
        $stats = is_array($in['stats'] ?? null) ? $in['stats'] : [];
        $merged = with_lock(project_dir($id), function () use ($id, $file, $stats) {
            $known = [];
            foreach (project_vocab($id)['words'] as $w) {
                $known[$w['id']] = true;
            }
            $cur = json_read($file, []);
            foreach ($stats as $wid => $st) {
                if (!is_string($wid) || !isset($known[$wid]) || !is_array($st)) {
                    continue;
                }
                $t = max(0, (int)($st['t'] ?? 0));
                if (isset($cur[$wid]) && (int)($cur[$wid]['t'] ?? 0) > $t) {
                    continue;
                }
                $cur[$wid] = [
                    'r' => max(0, min(99999, (int)($st['r'] ?? 0))),
                    'w' => max(0, min(99999, (int)($st['w'] ?? 0))),
                    't' => $t,
                    'x' => empty($st['x']) ? 0 : 1,
                    'c' => max(0, min(3, (int)($st['c'] ?? 0))),
                ];
            }
            foreach (array_keys($cur) as $wid) {
                if (!isset($known[$wid])) {
                    unset($cur[$wid]);
                }
            }
            json_write($file, $cur ?: new stdClass());
            return $cur;
        });
        out(['ok' => true, 'stats' => (object)$merged]);

    case 'device_code':
        $s = client_secret();
        out(['ok' => true, 'code' => strtoupper(implode('-', str_split($s, 4)))]);

    case 'device_link':
        need_post();
        need_writable();
        $code = strtolower(preg_replace('/[^a-fA-F0-9]/', '', (string)($in['code'] ?? '')) ?? '');
        if (!valid_secret($code)) {
            err('Der Code ist ungültig. Er hat 32 Zeichen (0–9, A–F).');
        }
        if (hash_equals(client_secret(), $code)) {
            err('Dieses Gerät ist schon damit verbunden.');
        }
        $oldHash = client_hash();
        $newHash = client_hash($code);
        $target = client_projects($newHash);
        if (!$target && !is_file(client_index_path($newHash))) {
            err('Zu diesem Code gibt es keine Projekte.');
        }
        foreach (client_projects($oldHash) as $pid) {
            $meta = project_meta($pid);
            if ($meta && hash_equals((string)$meta['owner'], $oldHash)) {
                $meta['owner'] = $newHash;
                json_write(project_dir($pid) . '/meta.php', $meta);
                $target[] = $pid;
            }
        }
        client_projects_save($target, $newHash);
        @unlink(client_index_path($oldHash));
        set_client_cookie($code);
        out(['ok' => true]);

    default:
        err('Unbekannte Aktion.', 404);
}

function mb_lower(string $s): string
{
    return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
}

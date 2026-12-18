<?php
// SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

const LANGUAGES = [
    'en' => ['Englisch',     'EN', 'eng', 'en'],
    'de' => ['Deutsch',      'DE', 'deu', 'de'],
    'fr' => ['Französisch',  'FR', 'fra', 'fr'],
    'es' => ['Spanisch',     'ES', 'spa', 'es'],
    'it' => ['Italienisch',  'IT', 'ita', 'it'],
    'tr' => ['Türkisch',     'TR', 'tur', 'tr'],
    'ku' => ['Kurdisch (Kurmancî)', 'KU', 'kmr', 'ku'],
    'ar' => ['Arabisch',     'AR', 'ara', 'ar'],
    'fa' => ['Persisch',     'FA', 'fas', 'fa'],
    'pl' => ['Polnisch',     'PL', 'pol', 'pl'],
    'ru' => ['Russisch',     'RU', 'rus', 'ru'],
    'uk' => ['Ukrainisch',   'UK', 'ukr', 'uk'],
    'nl' => ['Niederländisch', 'NL', 'nld', 'nl'],
    'pt' => ['Portugiesisch', 'PT', 'por', 'pt'],
];

function valid_lang($c): bool
{
    return is_string($c) && isset(LANGUAGES[$c]);
}

function languages_for_js(): array
{
    $out = [];
    foreach (LANGUAGES as $code => $l) {
        $out[$code] = ['name' => $l[0], 'short' => $l[1], 'ocr' => $l[2], 'tts' => $l[3]];
    }
    return $out;
}

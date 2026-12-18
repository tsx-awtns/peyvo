# Mitmachen

Schön, dass du Peyvo verbessern willst. Damit deine Änderung ins Projekt kommt, läuft alles über einen **Pull Request**.

## So geht's

1. Repository forken.
2. Einen eigenen Branch anlegen, z. B. `feature/neue-sprache` oder `fix/pdf-import`.
3. Änderung machen und lokal testen (`php -S localhost:8000`).
4. Pull Request erstellen und darin beschreiben:
   - **was** du geändert hast und **warum**
   - wie man es testen kann
   - Screenshots, wenn sich am Aussehen etwas ändert
   - bei Import-Änderungen: welche Datei-Arten du getestet hast
5. Wir schauen uns die Änderung an, geben Rückmeldung und übernehmen sie, wenn alles passt.

Für größere Ideen am besten vorher ein Issue aufmachen, damit wir kurz darüber reden können.

## Regeln, damit Updates weiter funktionieren

Der Trainer wird aktualisiert, indem man einfach alle Dateien ersetzt. Das muss so bleiben:

- **Keine Daten im Code-Ordner** – alles, was Nutzer anlegen, gehört nach `data/`.
- **Datenformat nicht brechen** – neue Felder sind okay, aber alte Projekte müssen ohne Umwandlung weiter laufen. Fehlende Felder bekommen einen Standardwert.
- **Einstellungen** nur über `inc/config.php` mit `defined(...) || define(...)`, damit `config.local.php` sie überschreiben kann.
- **Keine externen Dienste oder CDNs** – Bibliotheken kommen nach `assets/vendor/` (mit Lizenzdatei).
- **Keine Datenbank, kein Login** – das ist Absicht.
- PHP 7.4 muss weiter laufen.
- Keine Standard-Browser-Elemente wie `<select>` oder `confirm()` sichtbar machen – dafür gibt es `UI.select` und `UI.confirm` in `assets/common.js`.

## Code

- Einrückung: 2 Leerzeichen in JS/CSS, 4 in PHP
- Texte in der Oberfläche auf Deutsch
- kurze, klare Namen; Kommentare nur, wo etwas nicht offensichtlich ist
- neue Dateien bekommen oben `SPDX-License-Identifier: Apache-2.0`

## Testen vor dem Pull Request

- Projekt erstellen, Datei importieren, speichern
- Karten, Multiple Choice und „Falsche“ durchspielen
- auf dem Handy (schmales Fenster) und am PC ansehen
- Update-Test: alte Version mit Daten, neue Dateien drüberkopieren, alles läuft noch

## Lizenz deiner Beiträge

Mit einem Pull Request stimmst du zu, dass dein Beitrag unter der Apache License 2.0 des Projekts veröffentlicht wird (siehe Abschnitt 5 der Lizenz).

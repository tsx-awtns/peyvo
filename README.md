<p align="center"><img src="assets/logo-wordmark.svg" alt="Peyvo" width="320"></p>

<p align="center"><b>Vokabeln lernen aus deinen eigenen Listen.</b></p>

# Peyvo

*„Peyv“ ist Kurdisch (Kurmancî) und heißt „Wort“.*

Peyvo ist ein Vokabeltrainer zum Selbst-Hosten. Du lädst deine Vokabelliste hoch (PDF, Word, Excel, Foto …), die Vokabeln werden erkannt, und dann lernst du mit Karteikarten, Multiple Choice und einer Liste deiner Fehler.

Kein Login, keine Datenbank – nur PHP und ein Ordner für die Daten.

## Funktionen

- **Projekte** – z. B. „Englisch Berufsschule“ oder „Französisch Lektion 1“, jedes mit eigenen Listen und eigenem Fortschritt
- **Import** aus PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), OpenOffice (.odt/.ods/.odp), CSV, TXT, HTML und Fotos/Scans
  - Spalten, Überschriften, Lautschrift und umgebrochene Zeilen werden erkannt
  - Fotos und Scans werden per Texterkennung gelesen, auch wenn sie gedreht sind
  - doppelte Vokabeln werden erkannt und nicht nochmal gespeichert
  - vor dem Speichern kann alles in einer Tabelle geprüft und geändert werden
- **Lernen**
  - Karteikarten (tippen zum Umdrehen, wischen für gewusst / nochmal)
  - Multiple Choice mit 4 Antworten
  - „Falsche“: jedes falsche Wort landet dort und verschwindet erst nach 3× richtig
  - Test mit 15 zufälligen Wörtern, Abfrage in beide Richtungen
  - Sprachausgabe mit den Stimmen des Geräts
- **Sprachen**: Englisch, Deutsch, Französisch, Spanisch, Italienisch, Türkisch, Kurdisch (Kurmancî), Arabisch, Persisch, Polnisch, Russisch, Ukrainisch, Niederländisch, Portugiesisch
- **PC und Handy**: Fortschritt wird auf dem Server gespeichert, Geräte lassen sich per Code verbinden

Die hochgeladenen Dateien werden im Browser gelesen. Auf dem Server landen nur die erkannten Vokabeln. Alle Bibliotheken liegen im Projekt, es werden keine externen Dienste geladen.

## Installation

Voraussetzungen: PHP 7.4 oder neuer (8.x empfohlen), Apache oder nginx.

1. Den Ordner `peyvo` auf den Webserver kopieren, z. B. nach `/public_html/peyvo/`.
2. Dem Ordner `data` Schreibrechte für PHP geben (meist `775`).
3. `https://deine-seite.de/peyvo/` öffnen.

Bei **nginx** werden `.htaccess`-Dateien ignoriert. Die Daten sind trotzdem geschützt (sie werden als `.php`-Dateien gespeichert, die nichts ausgeben). Zusätzlich empfohlen:

```nginx
location ~ /peyvo/(data|inc)/ { deny all; }
```

### Lokal testen

```bash
git clone https://github.com/tsx-awtns/peyvo.git
cd peyvo
php -S 0.0.0.0:8000
```

Dann `http://localhost:8000/` öffnen. Vom Handy im gleichen WLAN: `http://<IP-vom-PC>:8000/`.

## Update

> **Hinweis für Umsteiger vom alten Namen:** Wenn du den Ordner auf dem Server umbenennst (z. B. von `vokabeltrainer` nach `peyvo`), ändert sich die Adresse – und Browser schicken ihren Geräte-Schlüssel nur an die alte Adresse. Zeig vorher unter „Geräte verbinden“ deinen Code an und gib ihn danach unter der neuen Adresse ein. Oder lass den Ordnernamen einfach, wie er ist.

Neue Version herunterladen und **alle Dateien überschreiben**. Diese Dinge bleiben dabei erhalten:

- der Ordner `data/` mit allen Projekten und dem Fortschritt
- `inc/config.local.php` mit deinen eigenen Einstellungen

Danach die Seite einmal mit `Strg + F5` neu laden. Alte Datenstände werden automatisch weiter verwendet.

## Einstellungen

Kopiere `inc/config.local.example.php` nach `inc/config.local.php` und passe sie an, z. B.:

```php
define('DATA_DIR', '/home/benutzer/peyvo-daten'); // Daten außerhalb des Webroots
define('APP_REPO', 'https://github.com/dein-name/peyvo');
define('MAX_WORDS', 5000);
```

## Zugriff ohne Login

Jedes Gerät bekommt beim ersten Besuch einen zufälligen Schlüssel (Cookie). Ein Projekt gehört dem Gerät, das es erstellt hat – alle anderen sehen „Kein Zugriff“.

Um auf PC und Handy zu lernen: Auf der Startseite unter „Geräte verbinden“ den Code anzeigen und auf dem anderen Gerät eingeben. Wer seine Cookies löscht und den Code nicht notiert hat, kommt nicht mehr an seine Projekte.

## Aufbau

```
index.php            Startseite und Trainer
api.php              Schnittstelle (Projekte, Import, Fortschritt, Geräte)
inc/
  bootstrap.php      Speicher, Zugriff, Hilfsfunktionen
  config.php         Standard-Einstellungen
  languages.php      Sprachen
  sample.php         Beispiel-Vokabeln
  views/             HTML der Seiten
assets/
  app.css            Design
  common.js          gemeinsame Funktionen, eigene Bedienelemente
  home.js            Startseite
  trainer.js         Lernen, Fortschritt, Bearbeiten
  import.js          Datei lesen und Vokabeln erkennen
  vendor/            pdf.js, Tesseract.js, JSZip
data/                Projekte (wird automatisch angelegt)
```

## Logo

Das Logo liegt in `assets/`: `logo.svg` (App-Symbol), `logo-wordmark.svg` (Symbol mit Schriftzug), `favicon.svg` und PNG-Größen in `assets/icons/`. Das P ist gleichzeitig eine Sprechblase – das Wort, das man lernt – mit einer zweiten Karteikarte dahinter.

Das Logo gehört zum Namen Peyvo und ist **nicht** Teil der Open-Source-Lizenz (siehe NOTICE).

## Lizenz

Peyvo ist Open Source unter der **Apache License 2.0** (siehe [LICENSE](LICENSE) und [NOTICE](NOTICE)).

**Du darfst**
- Peyvo kostenlos nutzen, privat, in der Schule oder in der Firma
- ihn auf deinem eigenen Server hosten, auch für andere
- den Code ändern und erweitern
- veränderte Versionen weitergeben

**Du musst**
- die Dateien `LICENSE` und `NOTICE` mitgeben und die Copyright-Hinweise drin lassen
- bei veränderten Dateien kenntlich machen, dass du sie geändert hast
- erkennbar lassen, dass dein Projekt auf Peyvo beruht

**Du darfst nicht**
- eine veränderte Version unter dem Namen „Peyvo“ (oder einem verwechselbar ähnlichen Namen, mit dem Peyvo-Logo) veröffentlichen oder so tun, als wäre sie das Original – gib deiner Version einen eigenen Namen
- das Projekt als komplett deins ausgeben

Die Software kommt ohne Garantie. Die genauen Regeln stehen in der Lizenz.

## Mitmachen

Du hast Peyvo verbessert und möchtest, dass das hier im Projekt landet? Dann erstelle einen **Pull Request** in [tsx-awtns/peyvo](https://github.com/tsx-awtns/peyvo) und zeig uns, was du geändert hast. Wie das geht, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

Änderungen kommen nur über einen Pull Request ins Projekt – und erst, nachdem wir sie uns angesehen haben.

## Fehler gefunden?

Bitte ein [Issue](https://github.com/tsx-awtns/peyvo/issues) erstellen – mit Browser, Gerät und am besten der Datei, die nicht richtig erkannt wurde (oder einem Ausschnitt davon).

## Autor

Peyvo wird von **Eiris** entwickelt.

## Danke an

- [pdf.js](https://github.com/mozilla/pdf.js) – PDF lesen
- [Tesseract.js](https://github.com/naptha/tesseract.js) – Texterkennung
- [JSZip](https://github.com/Stuk/jszip) – Office-Dateien entpacken

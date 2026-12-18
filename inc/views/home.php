<div class="home">
  <header class="hero">
    <img class="logo" src="<?= e(asset('logo.svg')) ?>" alt="" width="56" height="56">
    <div>
      <h1><?= e(APP_NAME) ?></h1>
      <p class="muted"><?= e(APP_TAGLINE) ?>. Datei hochladen, Vokabeln werden erkannt – dann mit Karten, Multiple Choice und deinen Fehlern lernen.</p>
    </div>
  </header>

  <section class="create">
    <h2>Neues Projekt</h2>
    <form id="createForm" autocomplete="off">
      <div class="field f-name"><label for="newName">Name</label><input id="newName" maxlength="80" placeholder="z. B. Englisch Berufsschule" required></div>
      <div class="field"><label for="newA">Ich lerne</label><select id="newA"><?php foreach (LANGUAGES as $c => $l): ?><option value="<?= e($c) ?>"<?= $c === 'en' ? ' selected' : '' ?>><?= e($l[0]) ?></option><?php endforeach; ?></select></div>
      <div class="field"><label for="newB">Übersetzung in</label><select id="newB"><?php foreach (LANGUAGES as $c => $l): ?><option value="<?= e($c) ?>"<?= $c === 'de' ? ' selected' : '' ?>><?= e($l[0]) ?></option><?php endforeach; ?></select></div>
      <button class="btn dark" type="submit">Erstellen</button>
    </form>
    <button class="link" id="sampleBtn" type="button">oder Beispielprojekt mit 122 Vokabeln anlegen</button>
  </section>

  <section>
    <h2 class="sec-title">Meine Projekte</h2>
    <div id="projects" class="projects"><div class="muted">Lade …</div></div>
  </section>

  <section class="device">
    <h2 class="sec-title">Geräte verbinden</h2>
    <p class="muted small">Deine Projekte sind nur auf diesem Gerät sichtbar – ohne Login. Um sie auch auf dem Handy oder PC zu öffnen, zeig hier den Code an und gib ihn auf dem anderen Gerät ein. <b>Gib den Code niemandem</b>, er ist wie ein Schlüssel.</p>
    <div class="device-row">
      <button class="btn ghost" id="showCode" type="button">Meinen Code anzeigen</button>
      <form id="linkForm" class="link-form" autocomplete="off">
        <input id="linkCode" placeholder="Code vom anderen Gerät" spellcheck="false" autocapitalize="characters">
        <button class="btn ghost" type="submit">Verbinden</button>
      </form>
    </div>
    <div id="codeBox" class="codebox" hidden></div>
  </section>

  <footer class="foot">
    <?= e(APP_NAME) ?> <?= e(APP_VERSION) ?> · Open Source (Apache 2.0)<?php if (APP_REPO): ?> · <a href="<?= e(APP_REPO) ?>" target="_blank" rel="noopener">Quellcode</a><?php endif; ?>
  </footer>
</div>

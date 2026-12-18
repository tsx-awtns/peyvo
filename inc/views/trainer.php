<div class="app">

  <header class="top">
    <a class="pill round" href="./" title="Meine Projekte" aria-label="Zurück zu meinen Projekten">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
    </a>
    <div class="title">
      <h1 id="projName"><?= e($project['name']) ?></h1>
      <small id="projLangs"><?= e(LANGUAGES[$project['langA']][0] . ' → ' . LANGUAGES[$project['langB']][0]) ?></small>
    </div>
    <button class="pill round" id="importBtn" title="Datei importieren" aria-label="Vokabeln importieren">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
    </button>
    <button class="pill round" id="editBtn" title="Vokabeln bearbeiten" aria-label="Vokabeln bearbeiten">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
    </button>
    <button class="pill" id="dirBtn" title="Abfragerichtung wechseln">EN → DE</button>
    <button class="pill round" id="setBtn" title="Sprachausgabe" aria-label="Einstellungen Sprachausgabe">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>
    </button>
    <span class="hbreak"></span>
    <div class="seg" id="modeSeg">
      <button data-m="cards">Karten</button>
      <button data-m="mc"><span class="long">Multiple </span>Choice</button>
      <button data-m="wrong">Falsche<span class="badge zero" id="wrongCount">0</span></button>
    </div>
  </header>

  <aside class="side">
    <div class="decks" id="decks"></div>
    <div class="stats">
      <h3>Dein Fortschritt</h3>
      <div class="mastery" id="mastery"><i class="g"></i><i class="s"></i><i class="h"></i></div>
      <div class="stat"><span>Wörter gesamt</span><b id="stTotal">0</b></div>
      <div class="stat"><span>Schon geübt</span><b id="stSeen">0</b></div>
      <div class="stat"><span>Sicher (3× richtig)</span><b id="stGood">0</b></div>
      <div class="stat"><span>Falsche Wörter</span><b id="stHard">0</b></div>
    </div>
    <div class="keys">
      <h3>Tastatur</h3>
      <div><kbd>Leertaste</kbd>Karte umdrehen</div>
      <div><kbd>→</kbd>Gewusst <kbd>←</kbd>Nochmal</div>
      <div><kbd>1</kbd>–<kbd>4</kbd>Antwort wählen</div>
      <div><kbd>Enter</kbd>Weiter</div>
      <div><kbd>S</kbd>Vorlesen <kbd>L</kbd>Langsam</div>
    </div>
    <div class="sync" id="sync"></div>
  </aside>

  <main class="main">
    <div class="substyle" id="subStyle" hidden>
      <div class="seg">
        <button data-s="cards">als Karten</button>
        <button data-s="mc">als Multiple Choice</button>
      </div>
    </div>
    <div class="progress"><div class="bar"><i id="barFill"></i></div><span id="count">0 / 0</span><span class="streak" id="streak" hidden>🔥 <b>0</b></span></div>
    <div class="stage" id="stage"></div>
    <div id="ctrlWrap">
      <div class="controls" id="cardCtrl">
        <button class="btn no" id="noBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>Nochmal</button>
        <button class="flipbtn" id="flipBtn" title="Umdrehen (Leertaste)" aria-label="Karte umdrehen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg></button>
        <button class="btn yes" id="yesBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Gewusst</button>
      </div>
      <div class="sub">
        <button class="link" id="shuffleBtn">Neu mischen</button>
        <button class="link" id="testBtn">Test: 15 zufällige</button>
      </div>
    </div>
  </main>
</div>
<dialog id="dlg">
  <div class="dlg">
    <h2>Sprachausgabe <button class="pill round" data-close aria-label="Schließen">✕</button></h2>
    <div class="field"><label for="vEn" id="vEnLabel">Stimme</label><select id="vEn"></select></div>
    <div class="field"><label for="vDe" id="vDeLabel">Stimme</label><select id="vDe"></select></div>
    <div class="field">
      <label>Tempo</label>
      <div class="seg full" id="rateSeg">
        <button type="button" data-r="0.6">Langsam</button>
        <button type="button" data-r="0.8">Ruhig</button>
        <button type="button" data-r="0.95">Normal</button>
        <button type="button" data-r="1.15">Schnell</button>
      </div>
    </div>
    <label class="toggle"><span>Neue Karte automatisch vorlesen</span><input type="checkbox" class="switch" id="autoRead"></label>
    <label class="toggle"><span id="readDeLabel">Übersetzung auch vorlesen</span><input type="checkbox" class="switch" id="readDe"></label>
    <button class="btn dark wide" id="testVoice">Stimme testen</button>
    <p class="note" id="voiceNote">Die besten Stimmen heißen meist „Natural“, „Online“, „Google“ oder „Premium“. iPhone: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Englisch, dort eine bessere Stimme laden.</p>
  </div>
</dialog>
<dialog id="impDlg" class="big">
  <div class="dlg">
    <h2><span id="impTitle">Vokabeln importieren</span> <button class="pill round" data-close aria-label="Schließen">✕</button></h2>

    <div id="impStart">
      <label class="drop" id="drop">
        <input type="file" id="impFile" multiple
          accept=".pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.csv,.tsv,.txt,.html,.htm,.jpg,.jpeg,.png,.webp,.gif,.bmp,image/*">
        <span class="ico"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg></span>
        <b>Datei auswählen</b>
        <span class="muted small">oder hierher ziehen – auch mehrere auf einmal</span>
        <span class="formats"><span>PDF</span><span>WORD</span><span>EXCEL</span><span>POWERPOINT</span><span>ODT/ODS</span><span>CSV</span><span>TXT</span><span>FOTO/SCAN</span></span>
      </label>
      <button class="link paste-toggle" id="pasteToggle" type="button" aria-expanded="false">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
        Oder Text einfügen
      </button>
      <div class="paste" id="pasteBox" hidden>
        <textarea id="impText" rows="7" placeholder="apprenticeship – die Ausbildung&#10;client; der Kunde&#10;colleague	der Kollege"></textarea>
        <button class="btn ghost" id="impTextBtn" type="button">Text erkennen</button>
      </div>
      <p class="note">Die Datei wird in deinem Browser gelesen – nur die erkannten Vokabeln werden gespeichert, nicht die Datei selbst. Fotos und Scans werden per Texterkennung gelesen (das dauert etwas).</p>
    </div>

    <div id="impWork" hidden>
      <div class="work">
        <div class="spinner"></div>
        <div id="impStatus">Lese Datei …</div>
        <div class="bar"><i id="impBar"></i></div>
      </div>
    </div>

    <div id="impReview" hidden>
      <div class="rev-head">
        <div class="field"><label for="impTarget">Speichern in</label><select id="impTarget"></select></div>
        <div class="field" id="impListWrap"><label for="impList">Name der neuen Liste</label><input id="impList" maxlength="120"></div>
      </div>
      <div class="rev-info" id="impInfo"></div>
      <div class="rev-tools">
        <button class="link" id="impSwap" type="button">⇄ Spalten tauschen</button>
        <button class="link" id="impAll" type="button">Alle an/aus</button>
        <button class="link" id="impAdd" type="button">+ Zeile</button>
      </div>
      <div class="table-wrap">
        <table class="rev">
          <thead><tr><th></th><th><div class="pair-h"><span class="hA">Fremdsprache</span><span class="hB">Übersetzung</span><span>Kapitel</span></div></th><th></th></tr></thead>
          <tbody id="impRows"></tbody>
        </table>
      </div>
      <div class="rev-foot">
        <button class="btn ghost" id="impBack" type="button">Andere Datei</button>
        <button class="btn dark" id="impSave" type="button">Übernehmen</button>
      </div>
    </div>
  </div>
</dialog>
<dialog id="edDlg" class="big">
  <div class="dlg">
    <h2>Vokabeln bearbeiten <button class="pill round" data-close aria-label="Schließen">✕</button></h2>
    <div class="field"><label for="edName">Projektname</label><input id="edName" maxlength="80"></div>
    <div class="fields2">
      <div class="field"><label for="edA">Ich lerne</label><select id="edA"><?php foreach (LANGUAGES as $c => $l): ?><option value="<?= e($c) ?>"<?= $c === $project['langA'] ? ' selected' : '' ?>><?= e($l[0]) ?></option><?php endforeach; ?></select></div>
      <div class="field"><label for="edB">Übersetzung in</label><select id="edB"><?php foreach (LANGUAGES as $c => $l): ?><option value="<?= e($c) ?>"<?= $c === $project['langB'] ? ' selected' : '' ?>><?= e($l[0]) ?></option><?php endforeach; ?></select></div>
    </div>
    <div class="ed-lists" id="edLists"></div>
    <input id="edSearch" class="search" placeholder="Suchen …" type="search">
    <div class="table-wrap">
      <table class="rev">
        <thead><tr><th><div class="pair-h"><span class="hA">Fremdsprache</span><span class="hB">Übersetzung</span><span>Kapitel</span></div></th><th></th></tr></thead>
        <tbody id="edRows"></tbody>
      </table>
    </div>
    <div class="rev-foot">
      <button class="btn no" id="edDelProject" type="button">Projekt löschen</button>
      <button class="btn dark" id="edSave" type="button">Speichern</button>
    </div>
  </div>
</dialog>

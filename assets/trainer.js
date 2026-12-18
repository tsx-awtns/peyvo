// SPDX-License-Identifier: Apache-2.0
"use strict";

const PID = APP.project.id;
const NEED = 3;
let LA = APP.project.langA || "en";
let LB = APP.project.langB || "de";

let VOCAB = APP.vocab;
let ALL = [];
let LISTS = [];

function setVocab(v) {
  VOCAB = v;
  LISTS = v.lists || [];
  const names = Object.fromEntries(LISTS.map(l => [l.id, l.name]));
  ALL = (v.words || []).map(w => ({ ...w, listName: names[w.list] || "" }));
  $("stTotal").textContent = ALL.length;
}

const SKEY = "stats_" + PID;
let stats = store.get(SKEY, {});
let dirty = new Set();
let online = false, saveTimer = null;

async function loadServer() {
  try {
    const { stats: srv } = await api("progress", null, { p: PID });
    for (const [id, s] of Object.entries(srv)) if (!stats[id] || (s.t || 0) > (stats[id].t || 0)) stats[id] = s;
    for (const [id, s] of Object.entries(stats)) if (!srv[id] || (s.t || 0) > (srv[id].t || 0)) dirty.add(id);
    online = true;
    store.set(SKEY, stats);
    setSync("Fortschritt wird auf dem Server gespeichert.");
    renderStats();
    if (dirty.size) pushStats();
    if (mode === "wrong" && !queue.length) start();
  } catch (e) {
    setSync("Nur auf diesem Gerät gespeichert (" + e.message + ")");
  }
}
function payload() {
  const out = {};
  for (const id of dirty) if (stats[id]) out[id] = stats[id];
  return { p: PID, stats: out };
}
function pushStats() {
  if (!online || !dirty.size) return;
  const body = payload(); dirty = new Set();
  api("progress", body).catch(() => {
    Object.keys(body.stats).forEach(id => dirty.add(id));
    setSync("Speichern fehlgeschlagen – wird später erneut versucht.");
  });
}
function saveStats() {
  store.set(SKEY, stats); renderStats();
  clearTimeout(saveTimer); saveTimer = setTimeout(pushStats, 700);
}
function flushStats() {
  if (!online || !dirty.size) return;
  clearTimeout(saveTimer);
  try {
    if (navigator.sendBeacon("api.php?a=progress", new Blob([JSON.stringify(payload())], { type: "application/json" }))) dirty = new Set();
  } catch (e) {}
}
addEventListener("pagehide", flushStats);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushStats(); });

function record(card, ok) {
  const s = stats[card.id] || { r: 0, w: 0, t: 0, x: 0, c: 0 };
  let removed = false;
  if (ok) {
    s.r++;
    if (s.x) { s.c = (s.c || 0) + 1; if (s.c >= NEED) { s.x = 0; s.c = 0; removed = true; } }
  } else { s.w++; s.x = 1; s.c = 0; }
  s.t = Date.now();
  stats[card.id] = s; dirty.add(card.id); saveStats();
  return removed;
}
const isHard = c => { const s = stats[c.id]; return !!(s && s.x); };
function setSync(t) { $("sync").textContent = t; }
function renderStats() {
  let seen = 0, good = 0, hard = 0;
  for (const c of ALL) {
    const s = stats[c.id]; if (!s) continue;
    seen++; if (isHard(c)) hard++; else if (s.r >= 3) good++;
  }
  $("stSeen").textContent = seen; $("stGood").textContent = good; $("stHard").textContent = hard;
  const b = $("wrongCount"); b.textContent = hard; b.classList.toggle("zero", hard === 0);
  const n = Math.max(1, ALL.length), m = $("mastery");
  if (m) {
    m.children[0].style.width = (good / n * 100) + "%";
    m.children[1].style.width = ((seen - good - hard) / n * 100) + "%";
    m.children[2].style.width = (hard / n * 100) + "%";
  }
}

const Speech = {
  ok: "speechSynthesis" in window,
  voices: [], va: null, vb: null,
  rate: store.get("rate", 0.9), auto: store.get("auto", false), readDe: store.get("readDe", false),
  score(v) {
    const n = v.name.toLowerCase(); let s = 0;
    if (/natural|neural/.test(n)) s += 8;
    if (/online/.test(n)) s += 5;
    if (/premium|enhanced|verbessert/.test(n)) s += 6;
    if (/google/.test(n)) s += 4;
    if (/compact|espeak|novelty|bad news|bells|whisper|zarvox|trinoids|jester|organ|bubbles|cellos|albert|fred|junior|ralph|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy/.test(n)) s -= 10;
    if (v.localService === false) s += 1;
    return s;
  },
  forLang(code) {
    const tts = (LANGS[code] && LANGS[code].tts) || code;
    return this.voices.filter(v => v.lang.replace("_", "-").toLowerCase().startsWith(tts));
  },
  load() {
    if (!this.ok) return;
    this.voices = speechSynthesis.getVoices();
    const pick = code => {
      const list = this.forLang(code);
      const saved = store.get("voice_" + code, "");
      const byName = list.find(v => v.name === saved);
      if (byName) return byName;
      const pref = v => (code === "en" && /GB/i.test(v.lang)) || (code === "de" && /DE/i.test(v.lang)) ? 1 : 0;
      return list.sort((a, b) => (this.score(b) + pref(b)) - (this.score(a) + pref(a)))[0] || null;
    };
    this.va = pick(LA); this.vb = pick(LB);
    fillVoiceSelect("vEn", LA, this.va); fillVoiceSelect("vDe", LB, this.vb);
  },
  clean(t, code) {
    t = t.replace(/\(.*?\)/g, "");
    if (code === "en") t = t.replace(/\bsth\b/g, "something").replace(/\bsb\b/g, "somebody");
    if (code === "de") t = t.replace(/\bjdn\.?/g, "jemanden").replace(/\bjdm\.?/g, "jemandem").replace(/\betw\.?/g, "etwas");
    return t.replace(/;/g, ",").replace(/\//g, ", ").replace(/\s+/g, " ").trim();
  },
  say(text, side = "a", slow = false, btn = null) {
    if (!this.ok) return;
    const code = side === "a" ? LA : LB;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(this.clean(text, code));
    const v = side === "a" ? this.va : this.vb;
    if (v) u.voice = v;
    u.lang = v ? v.lang : ((LANGS[code] && LANGS[code].tts) || code);
    u.rate = slow ? Math.max(0.5, this.rate * 0.65) : this.rate;
    document.querySelectorAll(".spk.talking").forEach(b => b.classList.remove("talking"));
    if (btn) { btn.classList.add("talking"); u.onend = u.onerror = () => btn.classList.remove("talking"); }
    setTimeout(() => speechSynthesis.speak(u), 40);
  }
};
function fillVoiceSelect(id, code, current) {
  const sel = $(id);
  const list = Speech.forLang(code).sort((a, b) => Speech.score(b) - Speech.score(a));
  sel.innerHTML = list.length
    ? list.map(v => `<option value="${esc(v.name)}" ${current && v.name === current.name ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")
    : `<option value="">Keine Stimme für ${esc(langName(code))} auf diesem Gerät</option>`;
}
if (Speech.ok) { Speech.load(); speechSynthesis.onvoiceschanged = () => Speech.load(); }

const ICON_SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
const ICON_SLOW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2h4"/></svg>';
const ICON_FLIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>';
function speakerHTML(side) {
  if (!Speech.ok) return "";
  return `<div class="speakers">
    <button class="spk" data-side="${side}" data-slow="1" title="Langsam vorlesen (L)">${ICON_SLOW}</button>
    <button class="spk" data-side="${side}" title="Vorlesen (S)">${ICON_SPK}</button></div>`;
}
const chip = side => `<span class="chip ${side}"><i></i>${esc(langName(side === "a" ? LA : LB))}</span>`;
const wordCls = t => "word" + (t.length > 28 ? " long" : "");

let deckId = store.get("deck_" + PID, "all");
let mode = store.get("mode", "cards");
let wrongStyle = store.get("wstyle", "mc");
let reverse = store.get("rev_" + PID, false);
const style = () => mode === "wrong" ? wrongStyle : mode;
let queue = [], total = 0, known = 0, wrong = [], firstWrong = new Set(), flipped = false, testMode = false, answered = false;
let streak = 0;

function deckCards(id) { return id === "all" ? ALL : ALL.filter(c => c.list === id); }

function renderDecks() {
  if (deckId !== "all" && !LISTS.some(l => l.id === deckId)) deckId = "all";
  const decks = [{ id: "all", name: "Alle" }, ...LISTS];
  $("decks").innerHTML = (LISTS.length > 1 ? decks : decks.slice(0, 1)).map(d =>
    `<button class="deck ${d.id === deckId ? "on" : ""}" data-d="${esc(d.id)}" title="${esc(d.name)}"><span>${esc(d.name)}</span><span>${deckCards(d.id).length}</span></button>`
  ).join("");
  document.querySelectorAll(".deck").forEach(b => b.onclick = () => {
    deckId = b.dataset.d; store.set("deck_" + PID, deckId); renderDecks();
    if (mode === "wrong") setMode("cards"); else start();
  });
}

function start(test = false, cards = null) {
  testMode = mode === "wrong" ? false : test;
  let list = cards || shuffle(mode === "wrong" ? ALL.filter(isHard) : deckCards(deckId));
  if (testMode) list = list.slice(0, 15);
  queue = list; total = list.length; known = 0; wrong = []; firstWrong = new Set(); streak = 0;
  $("ctrlWrap").style.display = "";
  render();
}

function renderStreak(pop = false) {
  const el = $("streak");
  el.hidden = streak < 3;
  el.querySelector("b").textContent = streak;
  if (pop && streak >= 3) { el.classList.add("pop"); setTimeout(() => el.classList.remove("pop"), 200); }
}

function render() {
  $("count").textContent = mode === "wrong" ? `${known} / ${total} gelernt` : `${known} / ${total}`;
  $("barFill").style.width = total ? (known / total * 100) + "%" : "0";
  $("cardCtrl").style.display = style() === "cards" ? "" : "none";
  $("subStyle").hidden = mode !== "wrong";
  $("testBtn").style.display = mode === "wrong" ? "none" : "";
  document.querySelectorAll("#subStyle button").forEach(b => b.classList.toggle("on", b.dataset.s === wrongStyle));
  renderStreak();
  if (!ALL.length) return renderEmptyProject();
  if (!queue.length) return mode === "wrong" ? renderWrongDone() : renderDone();
  style() === "cards" ? renderCard() : renderMC();
}

function next(ok) {
  if (!queue.length) return;
  const c = queue.shift();
  const removed = record(c, ok);
  streak = ok ? streak + 1 : 0;
  renderStreak(ok);
  if (removed) toast(`„${c.en}“ gelernt – aus „Falsche“ entfernt`);
  if (mode === "wrong") {
    if (removed) known++;
    else if (ok) queue.push(c);
    else queue.splice(Math.min(queue.length, 2), 0, c);
    return render();
  }
  if (ok) known++;
  else {
    if (!firstWrong.has(c)) { firstWrong.add(c); wrong.push(c); }
    queue.splice(Math.min(queue.length, 3 + (Math.random() * 3 | 0)), 0, c);
  }
  render();
}

function groupLine(c, hint = "") {
  let left;
  if (mode === "wrong") {
    const n = (stats[c.id] && stats[c.id].c) || 0;
    const dots = Array.from({ length: NEED }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
    left = `<span class="dots">${dots}</span>noch ${NEED - n}× richtig`;
  } else {
    const ln = LISTS.length > 1 && deckId === "all" && c.listName && !c.listName.toLowerCase().includes((c.grp || "").toLowerCase()) ? c.listName : "";
    const label = [c.grp, ln].filter(Boolean).join(" · ");
    left = (testMode ? "Test · " : "") + esc(label);
  }
  return `<span class="g-name">${left}</span>${hint ? `<span class="g-hint">${hint}</span>` : ""}`;
}

function autoRead(c) {
  if (!Speech.auto) return;
  if (!reverse) Speech.say(c.en, "a");
  else if (Speech.readDe) Speech.say(c.de, "b");
}
function bindSpeakers(root, c) {
  root.querySelectorAll(".spk").forEach(b => b.onclick = e => {
    e.stopPropagation();
    const side = b.dataset.side;
    Speech.say(side === "a" ? c.en : c.de, side, !!b.dataset.slow, b);
  });
}

function renderCard() {
  const c = queue[0];
  const fA = !reverse;
  const fs = fA ? "a" : "b", bs = fA ? "b" : "a";
  const ft = fA ? c.en : c.de, bt = fA ? c.de : c.en;
  const ipaHTML = c.ipa ? `<div class="ipa">${esc(c.ipa)}</div>` : "";
  const ghosts = queue.length > 2 ? '<div class="ghost g2"></div><div class="ghost g1"></div>' : queue.length > 1 ? '<div class="ghost g1"></div>' : "";
  const showSpk = side => side === "a" || Speech.readDe;
  flipped = false;
  $("stage").innerHTML = `
    <div class="stack">${ghosts}
      <div class="card" id="card">
        <div class="face front">
          ${chip(fs)}
          ${showSpk(fs) ? speakerHTML(fs) : ""}
          <span class="stamp ok">GEWUSST</span><span class="stamp no">NOCHMAL</span>
          <div class="${wordCls(ft)}" dir="auto">${esc(ft)}</div>${fA ? ipaHTML : ""}
          <div class="group">${groupLine(c, ICON_FLIP + "Tippen")}</div>
        </div>
        <div class="face back">
          ${chip(bs)}
          ${showSpk(bs) ? speakerHTML(bs) : ""}
          <span class="stamp ok">GEWUSST</span><span class="stamp no">NOCHMAL</span>
          <div class="${wordCls(bt)}" dir="auto">${esc(bt)}</div>${fA ? "" : ipaHTML}
          <div class="group">${groupLine(c)}</div>
        </div>
      </div>
    </div>`;
  const card = $("card");
  card.onclick = () => flip();
  bindSpeakers(card, c);
  addSwipe(card);
  autoRead(c);
}
function flip() {
  const card = $("card"); if (!card) return;
  flipped = !flipped; card.classList.toggle("flip", flipped);
  if (flipped && Speech.auto && reverse) Speech.say(queue[0].en, "a");
}
function addSwipe(card) {
  let x0 = null, y0 = null, dx = 0, moved = false;
  const stamps = () => card.querySelectorAll(flipped ? ".back .stamp" : ".front .stamp");
  const setStamp = d => { const [ok, no] = stamps(); ok.style.opacity = Math.max(0, Math.min(1, d / 90)); no.style.opacity = Math.max(0, Math.min(1, -d / 90)); };
  card.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; moved = false; }, { passive: true });
  card.addEventListener("touchmove", e => {
    if (x0 === null) return;
    dx = e.touches[0].clientX - x0;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.touches[0].clientY - y0)) {
      moved = true; card.style.transition = "none";
      card.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg) ${flipped ? "rotateY(180deg)" : ""}`;
      setStamp(dx);
    }
  }, { passive: true });
  card.addEventListener("touchend", e => {
    if (x0 === null) return; x0 = null;
    if (!moved) return;
    e.preventDefault();
    if (Math.abs(dx) > 90) {
      card.classList.add("swipe");
      card.style.transform = `translateX(${dx > 0 ? 700 : -700}px) rotate(${dx / 8}deg) ${flipped ? "rotateY(180deg)" : ""}`;
      card.style.opacity = 0;
      setTimeout(() => next(dx > 0), 220);
    } else { card.style.transition = ""; card.style.transform = flipped ? "rotateY(180deg)" : ""; setStamp(0); }
  });
}
function answerCard(ok) {
  const card = $("card");
  if (!card || card.classList.contains("swipe")) return;
  const [s1, s2] = card.querySelectorAll(flipped ? ".back .stamp" : ".front .stamp");
  (ok ? s1 : s2).style.opacity = 1;
  card.classList.add("swipe");
  card.style.transform = `translateX(${ok ? 520 : -520}px) rotate(${ok ? 14 : -14}deg) ${flipped ? "rotateY(180deg)" : ""}`;
  card.style.opacity = 0;
  setTimeout(() => next(ok), 200);
}

function distractors(c) {
  const ans = reverse ? "en" : "de";
  const pool = ALL.filter(x => x !== c && x[ans].toLowerCase() !== c[ans].toLowerCase());
  const same = shuffle(pool.filter(x => x.grp === c.grp && x.list === c.list));
  const sameList = shuffle(pool.filter(x => x.list === c.list && x.grp !== c.grp));
  const rest = shuffle(pool.filter(x => x.list !== c.list));
  const out = [], seen = new Set([c[ans].toLowerCase()]);
  for (const x of [...same, ...sameList, ...rest]) {
    const k = x[ans].toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k); out.push(x);
    if (out.length === 3) break;
  }
  return out;
}
function renderMC() {
  const c = queue[0];
  answered = false;
  const qKey = reverse ? "de" : "en", aKey = reverse ? "en" : "de";
  const qs = reverse ? "b" : "a";
  const options = shuffle([c, ...distractors(c)]);
  $("stage").innerHTML = `
    <div class="mc">
      <div class="q">
        ${chip(qs)}
        ${qs === "a" || Speech.readDe ? speakerHTML(qs) : ""}
        <div class="${wordCls(c[qKey])}" dir="auto">${esc(c[qKey])}</div>
        ${!reverse && c.ipa ? `<div class="ipa">${esc(c.ipa)}</div>` : ""}
        <div class="group">${groupLine(c)}</div>
      </div>
      <div class="opts">
        ${options.map((o, i) => `<button class="opt" data-i="${i}"><span class="n">${i + 1}</span><span class="t" dir="auto">${esc(o[aKey])}</span></button>`).join("")}
      </div>
      <button class="btn dark" id="mcNext" style="display:none">Weiter</button>
    </div>`;
  const root = $("stage");
  bindSpeakers(root, c);
  root.querySelectorAll(".opt").forEach(b => b.onclick = () => choose(+b.dataset.i, options, c));
  $("mcNext").onclick = () => next(false);
  autoRead(c);
}
function choose(i, options, c) {
  if (answered) return; answered = true;
  const btns = [...document.querySelectorAll(".opt")];
  const correctIdx = options.indexOf(c);
  btns.forEach((b, j) => { b.disabled = true; if (j !== i && j !== correctIdx) b.classList.add("dim"); });
  btns[correctIdx].classList.add("right");
  btns[correctIdx].querySelector(".n").textContent = "✓";
  if (Speech.auto && reverse) Speech.say(c.en, "a");
  if (i === correctIdx) setTimeout(() => next(true), 750);
  else {
    btns[i].classList.add("wrong");
    btns[i].querySelector(".n").textContent = "✕";
    const nb = $("mcNext"); nb.style.display = ""; nb.focus({ preventScroll: true });
  }
}

function ring(pct, label) {
  const r = 62, c = 2 * Math.PI * r;
  return `<div class="ring"><svg viewBox="0 0 150 150"><circle class="bgc" cx="75" cy="75" r="${r}"/>
    <circle class="fgc" cx="75" cy="75" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${c * (1 - pct)}"/></svg>
    <b>${Math.round(pct * 100)}%<small>${label}</small></b></div>`;
}
function animateRing() {
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll(".ring .fgc").forEach(el => el.style.strokeDashoffset = el.dataset.off)));
}
function renderDone() {
  $("ctrlWrap").style.display = "none";
  const first = total - wrong.length;
  const pct = total ? first / total : 0;
  const msg = pct === 1 ? "Perfekt – alles beim ersten Versuch!" : pct >= .8 ? "Sehr gut!" : pct >= .5 ? "Gut gemacht – da geht noch was." : "Weiter üben, das wird!";
  const list = wrong.length
    ? `<div class="list">${wrong.map(w => `<div><span dir="auto">${esc(w.en)}</span><span dir="auto">${esc(w.de)}</span></div>`).join("")}</div>` : "";
  $("stage").innerHTML = `
    <div class="done">
      ${ring(pct, first + " / " + total)}
      <h2>${msg}</h2>
      <p>${wrong.length ? `Diese ${wrong.length} findest du jetzt auch unter „Falsche“:` : "Du hast jede Vokabel sofort gewusst."}</p>
      ${list}
      <div class="row">
        ${wrong.length ? '<button class="btn no" id="againWrong">Falsche jetzt üben</button>' : ""}
        <button class="btn yes" id="againAll">${testMode ? "Neuer Test" : "Nochmal alle"}</button>
      </div>
    </div>`;
  animateRing();
  if ($("againWrong")) $("againWrong").onclick = () => setMode("wrong");
  $("againAll").onclick = () => start(testMode);
}
function renderWrongDone() {
  $("ctrlWrap").style.display = "none";
  const none = total === 0;
  $("stage").innerHTML = `
    <div class="empty">
      <div class="big">${none ? "✨" : "🎉"}</div>
      <h2>${none ? "Keine falschen Wörter" : "Alle falschen Wörter gelernt!"}</h2>
      <p>${none ? "Wenn du in „Karten“ oder „Multiple Choice“ etwas falsch hast, landet das Wort hier. Nach " + NEED + "× richtig verschwindet es wieder."
                : "Du hast " + total + " Wörter je " + NEED + "× richtig beantwortet. Die Liste ist jetzt leer."}</p>
      <button class="btn yes" id="toCards">Weiter mit Karten</button>
    </div>`;
  $("toCards").onclick = () => setMode("cards");
}
function renderEmptyProject() {
  $("ctrlWrap").style.display = "none";
  $("subStyle").hidden = true;
  $("stage").innerHTML = `
    <div class="empty-proj">
      <div class="big">📄</div>
      <h2>Noch keine Vokabeln</h2>
      <p>Lade deine Vokabelliste hoch – PDF, Word, Excel, PowerPoint, CSV oder ein Foto. Die Vokabeln werden automatisch erkannt.</p>
      <button class="btn dark" id="emptyImport">Datei hochladen</button>
    </div>`;
  $("emptyImport").onclick = () => Importer.open();
}

function setMode(m) {
  mode = m; store.set("mode", m);
  document.querySelectorAll("#modeSeg button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
  start(false);
}
document.querySelectorAll("#modeSeg button").forEach(b => b.onclick = () => setMode(b.dataset.m));
document.querySelectorAll("#subStyle button").forEach(b => b.onclick = () => {
  wrongStyle = b.dataset.s; store.set("wstyle", wrongStyle); if (queue.length) render();
});
$("yesBtn").onclick = () => answerCard(true);
$("noBtn").onclick = () => answerCard(false);
$("flipBtn").onclick = () => flip();
$("shuffleBtn").onclick = () => start(false);
$("testBtn").onclick = () => start(true);

function setLangLabels() {
  $("dirBtn").textContent = reverse ? `${langShort(LB)} → ${langShort(LA)}` : `${langShort(LA)} → ${langShort(LB)}`;
  $("projLangs").textContent = `${langName(LA)} → ${langName(LB)}`;
  $("vEnLabel").textContent = "Stimme " + langName(LA);
  $("vDeLabel").textContent = "Stimme " + langName(LB);
  $("readDeLabel").textContent = langName(LB) + " auch vorlesen";
}
$("dirBtn").onclick = () => { reverse = !reverse; store.set("rev_" + PID, reverse); setLangLabels(); if (queue.length) render(); };

const dlg = $("dlg");
$("setBtn").onclick = () => {
  Speech.load();
  markRate();
  $("autoRead").checked = Speech.auto; $("readDe").checked = Speech.readDe;
  if (!Speech.ok) $("voiceNote").textContent = "Dein Browser unterstützt keine Sprachausgabe.";
  dlg.showModal();
};
dlg.addEventListener("close", () => { if (queue.length) render(); });
const SAMPLE = { en: "Nice to meet you.", de: "Freut mich, dich kennenzulernen.", fr: "Enchanté de vous rencontrer.", es: "Encantado de conocerte.",
  it: "Piacere di conoscerti.", tr: "Tanıştığımıza memnun oldum.", ku: "Kêfxweş bûm.", ar: "تشرفت بمعرفتك.", fa: "از آشنایی با شما خوشوقتم.",
  pl: "Miło cię poznać.", ru: "Приятно познакомиться.", uk: "Приємно познайомитися.", nl: "Leuk je te ontmoeten.", pt: "Prazer em conhecê-lo." };
$("vEn").onchange = e => { store.set("voice_" + LA, e.target.value); Speech.load(); Speech.say(SAMPLE[LA] || "Hello", "a"); };
$("vDe").onchange = e => { store.set("voice_" + LB, e.target.value); Speech.load(); Speech.say(SAMPLE[LB] || "Hallo", "b"); };
function markRate() {
  const opts = [...document.querySelectorAll("#rateSeg button")];
  let best = opts[0];
  opts.forEach(b => { if (Math.abs(+b.dataset.r - Speech.rate) < Math.abs(+best.dataset.r - Speech.rate)) best = b; });
  opts.forEach(b => b.classList.toggle("on", b === best));
}
document.querySelectorAll("#rateSeg button").forEach(b => b.onclick = () => {
  Speech.rate = +b.dataset.r; store.set("rate", Speech.rate); markRate(); Speech.say(SAMPLE[LA] || "Hello", "a");
});
$("autoRead").onchange = e => { Speech.auto = e.target.checked; store.set("auto", Speech.auto); };
$("readDe").onchange = e => { Speech.readDe = e.target.checked; store.set("readDe", Speech.readDe); };
$("testVoice").onclick = () => Speech.say(SAMPLE[LA] || "Hello", "a");

document.addEventListener("keydown", e => {
  if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;
  const c = queue[0];
  const k = e.key.toLowerCase();
  if (k === "s" && c) Speech.say(c.en, "a");
  if (k === "l" && c) Speech.say(c.en, "a", true);
  if (style() === "cards" && c) {
    if (e.key === " ") { e.preventDefault(); flip(); }
    if (e.key === "ArrowRight") answerCard(true);
    if (e.key === "ArrowLeft") answerCard(false);
  }
  if (style() === "mc" && c) {
    if (/^[1-4]$/.test(e.key) && !answered) document.querySelector(`.opt[data-i="${+e.key - 1}"]`)?.click();
    if (e.key === "Enter" && answered) { e.preventDefault(); $("mcNext") && $("mcNext").style.display !== "none" && next(false); }
  }
});

Importer.langs = () => [LA, LB];
Importer.lists = () => LISTS;
Importer.existingKeys = () => new Set(ALL.map(w => vocabKey(w.en, w.de)));
$("importBtn").onclick = () => Importer.open();
Importer.onSave = async ({ target, list, words, source, hash }) => {
  const res = await api("import", { p: PID, target, list, source, hash, words });
  setVocab(res.vocab); renderDecks(); renderStats();
  if (res.list) { deckId = res.list; store.set("deck_" + PID, deckId); renderDecks(); }
  if (mode === "wrong") setMode("cards"); else start();
  toast(`${res.added} Vokabeln hinzugefügt` + (res.skipped ? ` · ${res.skipped} schon vorhanden` : ""), 3000);
};

const ed = { lists: [], words: [] };
function openEditor() {
  ed.lists = LISTS.map(l => ({ ...l }));
  ed.words = (VOCAB.words || []).map(w => ({ ...w }));
  $("edName").value = APP.project.name;
  $("edA").value = LA; $("edB").value = LB;
  $("edSearch").value = "";
  document.querySelectorAll("#edDlg .hA").forEach(e => e.textContent = langName(LA));
  document.querySelectorAll("#edDlg .hB").forEach(e => e.textContent = langName(LB));
  renderEditor();
  $("edDlg").showModal();
}
function renderEditor() {
  $("edLists").innerHTML = ed.lists.map(l => `
    <div class="ed-list">
      <input value="${esc(l.name)}" data-lid="${esc(l.id)}" maxlength="120" aria-label="Name der Liste">
      <span>${ed.words.filter(w => w.list === l.id).length}</span>
      <button data-dellist="${esc(l.id)}" type="button">Löschen</button>
    </div>`).join("");
  renderEdRows();
}
function renderEdRows() {
  const q = $("edSearch").value.trim().toLowerCase();
  let html = "";
  for (const l of [...ed.lists, { id: "", name: "" }]) {
    const rows = ed.words.filter(w => w.list === l.id && (!q || (w.en + " " + w.de + " " + w.grp).toLowerCase().includes(q)));
    if (!rows.length) continue;
    if (ed.lists.length > 1) html += `<tr class="group"><td colspan="2">${esc(l.name || "Ohne Liste")}</td></tr>`;
    html += rows.map(w => `
      <tr data-wid="${esc(w.id)}">
        <td class="pair">
          <input value="${esc(w.en)}" data-f="en" placeholder="${esc(langName(LA))}" class="en" dir="auto">
          <input value="${esc(w.de)}" data-f="de" placeholder="${esc(langName(LB))}" dir="auto">
          <input value="${esc(w.grp)}" data-f="grp" placeholder="–" class="g">
        </td>
        <td class="x"><button type="button" data-delw="${esc(w.id)}" aria-label="Löschen">✕</button></td>
      </tr>`).join("");
  }
  $("edRows").innerHTML = html || `<tr><td colspan="2" class="muted" style="padding:16px">Keine Vokabeln.</td></tr>`;
}
$("editBtn").onclick = openEditor;
$("edSearch").oninput = renderEdRows;
$("edRows").addEventListener("input", e => {
  const f = e.target.dataset.f; if (!f) return;
  const w = ed.words.find(x => x.id === e.target.closest("tr").dataset.wid);
  if (w) w[f] = e.target.value;
});
$("edRows").addEventListener("click", e => {
  const id = e.target.dataset.delw; if (!id) return;
  ed.words = ed.words.filter(w => w.id !== id);
  e.target.closest("tr").remove();
});
$("edLists").addEventListener("input", e => {
  const l = ed.lists.find(x => x.id === e.target.dataset.lid); if (l) l.name = e.target.value;
});
$("edLists").addEventListener("click", async e => {
  const id = e.target.dataset.dellist; if (!id) return;
  const l = ed.lists.find(x => x.id === id);
  const n = ed.words.filter(w => w.list === id).length;
  if (!await UI.confirm(`„${l.name}“ mit ${n} Vokabeln wird gelöscht.`, { title: "Liste löschen?", ok: "Löschen", danger: true })) return;
  ed.lists = ed.lists.filter(x => x.id !== id);
  ed.words = ed.words.filter(w => w.list !== id);
  renderEditor();
});
$("edSave").onclick = async () => {
  const btn = $("edSave"); btn.disabled = true;
  try {
    const name = $("edName").value.trim() || APP.project.name;
    const la = $("edA").value, lb = $("edB").value;
    if (la === lb) throw new Error("Bitte zwei verschiedene Sprachen wählen.");
    if (name !== APP.project.name || la !== LA || lb !== LB) {
      const r = await api("settings", { p: PID, name, langA: la, langB: lb });
      APP.project = { ...APP.project, ...r.project };
      LA = la; LB = lb;
      $("projName").textContent = name; document.title = name + " – " + (APP.name || "Peyvo");
      setLangLabels(); Speech.load();
    }
    const words = ed.words.filter(w => w.en.trim() && w.de.trim());
    const res = await api("save", { p: PID, lists: ed.lists, words });
    setVocab(res.vocab); renderDecks(); renderStats(); start();
    $("edDlg").close(); toast("Gespeichert");
  } catch (e) { toast(e.message, 3000); }
  finally { btn.disabled = false; }
};
$("edDelProject").onclick = async () => {
  if (!await UI.confirm(`„${APP.project.name}“ wird komplett gelöscht. Das kann nicht rückgängig gemacht werden.`, { title: "Projekt löschen?", ok: "Löschen", danger: true })) return;
  try { await api("delete", { p: PID }); store.del(SKEY); location.href = "./"; }
  catch (e) { toast(e.message, 3000); }
};

setVocab(VOCAB);
setLangLabels();
document.querySelectorAll("#modeSeg button").forEach(b => b.classList.toggle("on", b.dataset.m === mode));
renderDecks(); renderStats(); start();
loadServer();
if (new URLSearchParams(location.search).get("import") === "1" || !ALL.length) {
  history.replaceState(null, "", "?p=" + encodeURIComponent(PID));
  Importer.open();
}

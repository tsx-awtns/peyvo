// SPDX-License-Identifier: Apache-2.0
"use strict";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

const store = {
  get(k, d) { try { const v = localStorage.getItem("vok3_" + k); return v !== null ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("vok3_" + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem("vok3_" + k); } catch (e) {} }
};

async function api(action, data = null, params = {}) {
  const qs = new URLSearchParams({ a: action, ...params }).toString();
  const opt = { credentials: "same-origin", cache: "no-store", headers: {} };
  if (data !== null) {
    opt.method = "POST";
    opt.headers["Content-Type"] = "application/json";
    opt.body = JSON.stringify(data);
  }
  let res, json;
  try {
    res = await fetch("api.php?" + qs, opt);
    json = await res.json();
  } catch (e) {
    throw new Error("Server nicht erreichbar.");
  }
  if (!json || json.ok === false) throw new Error((json && json.error) || "Unbekannter Fehler.");
  return json;
}

let toastTimer;
function toast(t, ms = 2000) {
  const el = $("toast"); if (!el) return;
  el.textContent = t; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

document.addEventListener("click", e => {
  const c = e.target.closest("[data-close]");
  if (c) { c.closest("dialog")?.close(); return; }
  if (e.target.tagName === "DIALOG" && e.target.dataset.lock !== "1") e.target.close();
});

const LANGS = (window.APP && APP.langs) || {};
const langName = c => (LANGS[c] && LANGS[c].name) || String(c || "").toUpperCase();
const langShort = c => (LANGS[c] && LANGS[c].short) || String(c || "").toUpperCase();
const isRTL = c => c === "ar" || c === "fa";

const LANG_PROFILES = {
  de: { arts: ["der","die","das","den","dem","des","ein","eine","einen","einem","einer","sich"], chars: /[äöüßÄÖÜ]/,
        words: /\b(und|oder|mit|für|von|auf|zu|aus|bei|nach|nicht|sehr|eher|lieber|sofort|gleich|etw\.?|jdn\.?|jdm\.?|jmd\.?|etwas|jemand\w*|im|vom|zum|zur|beim|hier)\b/i,
        suffix: /(ung|heit|keit|schaft|lich|isch|ieren|igkeit|chen|tät|nis|ige|igen)$/i,
        extra: t => { const w = t.split(/\s+/); return (w.slice(1).some(x => /^[A-ZÄÖÜ][a-zäöüß]{2,}/.test(x)) && !/^[A-Z]/.test(w[0] || "")) ? 0.8 : 0; } },
  en: { arts: ["to","a","an","the"], chars: null,
        words: /\b(sth|sb|sb's|something|somebody|of|the|and|with|on|at|by|from|into|your|you|it|is|are|be)\b/i,
        suffix: /(ness|ship|ful|ous|ly|ing|ment|ity|ance|ence|able|ible|ive|ise|ize|ed|tion|sion)$/i,
        extra: t => (/\((pl|sg|AE|BE)\)/.test(t) ? 1.5 : 0) + ((t.match(/th|wh|ght|oo|ee|ea/gi) || []).length * 0.4) + (/^[a-z]/.test(t) ? 0.3 : 0) },
  fr: { arts: ["le","la","les","l'","l’","un","une","des","du","se","s'"], chars: /[éèêàâçùûôîœëï]/i,
        words: /\b(et|de|du|avec|pour|être|avoir|qn|qc|quelqu'un|quelque|chose|dans|sur|pas)\b/i, suffix: /(eux|euse|ment|ette|aire|oir|ière|eur|ée)$/i },
  es: { arts: ["el","la","los","las","un","una","unos","unas","se"], chars: /[ñáéíóú¿¡]/i,
        words: /\b(y|de|con|para|por|que|algo|alguien|en|del|al|muy)\b/i, suffix: /(ción|dad|mente|ado|ada|ero|era|ito|ita)$/i },
  it: { arts: ["il","lo","la","i","gli","le","un","uno","una","l'","l’"], chars: /[àèéìòù]/i,
        words: /\b(e|di|con|per|che|qc|qd|qualcosa|qualcuno|del|della|nel|molto)\b/i, suffix: /(zione|mente|are|ere|ire|ità|ino|ina|etto)$/i },
  pt: { arts: ["o","a","os","as","um","uma"], chars: /[ãõçáâêéíóôú]/i,
        words: /\b(e|de|com|para|que|do|da|em|não|muito)\b/i, suffix: /(ção|mente|dade|inho|inha)$/i },
  nl: { arts: ["de","het","een"], chars: /ij|[ëï]/i,
        words: /\b(en|van|met|voor|op|te|zijn|niet|ook|iets|iemand)\b/i, suffix: /(heid|lijk|ing|tje|je)$/i },
  pl: { arts: [], chars: /[ąćęłńóśźż]/i, words: /\b(i|w|z|na|się|do|nie|jest|coś|ktoś)\b/i, suffix: /(ość|anie|enie|ać|ić|ny|na)$/i },
  tr: { arts: ["bir"], chars: /[çğıöşüİ]/, words: /\b(ve|bir|ile|için|bu|da|de|çok)\b/i, suffix: /(lık|lik|luk|lük|mak|mek|ler|lar|siz|sız)$/i },
  ku: { arts: [], chars: /[êîûçş]/i, words: /\b(û|ji|bi|di|de|ku|ev|wek|li|jî|tiştek|kesek)\b/i, suffix: /(kirin|bûn|tî|în|an)$/i },
  ar: { script: "arabic", chars: /[ةىؤإأ]/ },
  fa: { script: "arabic", chars: /[پچژگ]/ },
  ru: { script: "cyrillic", chars: /[ыэъё]/i },
  uk: { script: "cyrillic", chars: /[іїєґ]/i }
};
for (const p of Object.values(LANG_PROFILES)) {
  if (p.arts && p.arts.length) p.artRe = new RegExp("^(" + p.arts.map(a => a.replace(/'/g, "['’]")).join("|") + ")\\s", "i");
}
function scriptOf(t) {
  let ar = 0, cy = 0, la = 0;
  for (const ch of t) {
    if (/[\u0600-\u06FF]/.test(ch)) ar++;
    else if (/[\u0400-\u04FF]/.test(ch)) cy++;
    else if (/[A-Za-zÀ-ɏ]/.test(ch)) la++;
  }
  if (ar > la && ar >= cy) return "arabic";
  if (cy > la) return "cyrillic";
  return la ? "latin" : "other";
}
function langScore(t, code) {
  t = String(t || "").trim();
  const p = LANG_PROFILES[code];
  if (!t || !p) return 0;
  const scr = scriptOf(t);
  const want = p.script || "latin";
  if (scr === "other") return 0;
  if (scr !== want) return -6;
  if (want !== "latin") return 6 + (p.chars && p.chars.test(t) ? 2 : 0);
  let s = 0;
  if (p.artRe && p.artRe.test(t)) s += 3;
  if (p.chars && p.chars.test(t)) s += 2;
  if (p.words && p.words.test(t)) s += 1.5;
  if (p.suffix) t.split(/[\s;,/]+/).forEach(w => { if (p.suffix.test(w.replace(/[.,;:)]+$/, ""))) s += 0.6; });
  if (p.extra) s += p.extra(t);
  return s;
}
function vocabKey(a, b) {
  const n = s => String(s || "").normalize("NFC").toLowerCase().replace(/[\s.,;:!?"'„“”‚‘’()\[\]\/\-–—]+/g, " ").trim();
  return n(a) + "|" + n(b);
}

const UI = (() => {
  const CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  let openPop = null;

  function closePop() {
    if (!openPop) return;
    openPop.pop.remove(); if (openPop.shade) openPop.shade.remove(); openPop.btn.setAttribute("aria-expanded", "false"); openPop.btn.classList.remove("open");
    openPop = null;
  }
  document.addEventListener("pointerdown", e => { if (openPop && !openPop.pop.contains(e.target) && !openPop.btn.contains(e.target)) closePop(); }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && openPop) { e.stopPropagation(); e.preventDefault(); const b = openPop.btn; closePop(); b.focus(); } }, true);
  addEventListener("resize", closePop);

  function select(sel) {
    if (sel._nice) return sel._nice;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "nsel"; btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    if (sel.id) { const lab = document.querySelector(`label[for="${sel.id}"]`); if (lab) { lab.htmlFor = ""; lab.addEventListener("click", () => btn.focus()); } }
    sel.after(btn); sel.classList.add("nsel-hidden"); sel.tabIndex = -1;
    const refresh = () => {
      const o = sel.options[sel.selectedIndex];
      btn.innerHTML = `<span class="nsel-t">${esc(o ? o.textContent : "")}</span>${CHEV}`;
      btn.disabled = sel.disabled || !sel.options.length;
    };
    Object.defineProperty(sel, "value", { configurable: true, get() { return valueDesc.get.call(this); }, set(v) { valueDesc.set.call(this, v); refresh(); } });
    new MutationObserver(refresh).observe(sel, { childList: true, subtree: true, attributes: true });
    sel.addEventListener("change", refresh);

    const choose = i => {
      if (sel.selectedIndex !== i) { sel.selectedIndex = i; refresh(); sel.dispatchEvent(new Event("change", { bubbles: true })); }
      closePop(); btn.focus();
    };
    function open() {
      if (openPop && openPop.btn === btn) return closePop();
      closePop();
      const pop = document.createElement("div");
      pop.className = "nsel-pop"; pop.setAttribute("role", "listbox");
      const title = (sel.closest(".field")?.querySelector("label")?.textContent || "").trim();
      pop.innerHTML = (title ? `<div class="nsel-head">${esc(title)}</div>` : "") +
        [...sel.options].map((o, i) => `<button type="button" role="option" data-i="${i}" class="${i === sel.selectedIndex ? "on" : ""}" ${o.disabled ? "disabled" : ""}><span>${esc(o.textContent)}</span>${i === sel.selectedIndex ? CHECK : ""}</button>`).join("");
      (btn.closest("dialog") || document.body).appendChild(pop);
      const mobile = innerWidth < 600;
      let shade = null;
      if (mobile) {
        pop.classList.add("sheet");
        shade = document.createElement("div"); shade.className = "nsel-shade";
        pop.before(shade);
      }
      else {
        const r = btn.getBoundingClientRect();
        pop.style.minWidth = r.width + "px";
        const below = innerHeight - r.bottom - 12, above = r.top - 12;
        const maxH = Math.max(160, Math.min(340, below > 220 || below > above ? below : above));
        pop.style.maxHeight = maxH + "px";
        pop.style.left = Math.min(r.left, innerWidth - Math.max(r.width, 220) - 10) + "px";
        if (below > 220 || below > above) pop.style.top = (r.bottom + 6) + "px";
        else pop.style.bottom = (innerHeight - r.top + 6) + "px";
      }
      pop.addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (b && !b.disabled) choose(+b.dataset.i); });
      pop.addEventListener("keydown", e => {
        const items = [...pop.querySelectorAll("button[data-i]:not([disabled])")];
        const k = items.indexOf(document.activeElement);
        if (e.key === "ArrowDown") { e.preventDefault(); (items[k + 1] || items[0]).focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); (items[k - 1] || items[items.length - 1]).focus(); }
        if (e.key === "Tab") closePop();
      });
      openPop = { pop, btn, shade };
      btn.setAttribute("aria-expanded", "true"); btn.classList.add("open");
      const cur = pop.querySelector("button.on") || pop.querySelector("button[data-i]");
      if (cur) { cur.focus({ preventScroll: true }); cur.scrollIntoView({ block: "nearest" }); }
    }
    btn.addEventListener("click", open);
    btn.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } });
    refresh();
    sel._nice = { refresh, btn };
    return sel._nice;
  }

  function confirmBox(text, { title = "Bist du sicher?", ok = "OK", cancel = "Abbrechen", danger = false } = {}) {
    return new Promise(res => {
      const d = document.createElement("dialog");
      d.className = "confirm";
      d.innerHTML = `<div class="dlg"><h2>${esc(title)}</h2><p>${esc(text)}</p>
        <div class="confirm-row"><button class="btn ghost" data-v="0" type="button">${esc(cancel)}</button>
        <button class="btn ${danger ? "danger" : "dark"}" data-v="1" type="button">${esc(ok)}</button></div></div>`;
      document.body.appendChild(d);
      let val = false;
      d.addEventListener("click", e => {
        const b = e.target.closest("[data-v]");
        if (b) { val = b.dataset.v === "1"; d.close(); }
        else if (e.target === d) d.close();
      });
      d.addEventListener("close", () => { d.remove(); res(val); });
      d.showModal();
      d.querySelector('[data-v="1"]').focus();
    });
  }

  function init(root = document) { root.querySelectorAll("select").forEach(select); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init());
  else init();
  return { select, confirm: confirmBox, init, closePop };
})();

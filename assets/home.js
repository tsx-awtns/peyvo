// SPDX-License-Identifier: Apache-2.0
"use strict";

function fmtDate(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

async function loadProjects() {
  const box = $("projects");
  try {
    const { projects } = await api("projects");
    if (!projects.length) {
      box.innerHTML = `<div class="empty-home">Noch keine Projekte auf diesem Gerät.<br>Erstelle oben ein Projekt und lade danach deine Vokabelliste hoch.</div>`;
      return;
    }
    box.innerHTML = projects.map(p => {
      const n = Math.max(1, p.words);
      const seenOnly = Math.max(0, p.seen - p.good - p.hard);
      return `
      <a class="proj" href="?p=${esc(p.id)}">
        <div class="p-top"><span class="lang">${esc(langShort(p.langA))} → ${esc(langShort(p.langB))}</span><b>${esc(p.name)}</b></div>
        <div class="mastery" title="sicher · geübt · falsch"><i class="g" style="width:${p.good / n * 100}%"></i><i class="s" style="width:${seenOnly / n * 100}%"></i><i class="h" style="width:${p.hard / n * 100}%"></i></div>
        <div class="p-meta">
          <span>${p.words} Vokabeln</span><span>${p.lists} ${p.lists === 1 ? "Liste" : "Listen"}</span>
          ${p.good ? `<span>${p.good} sicher</span>` : ""}${p.hard ? `<span class="h">${p.hard} falsch</span>` : ""}
          <span>${fmtDate(p.updated)}</span>
        </div>
        <button class="del" data-del="${esc(p.id)}" data-name="${esc(p.name)}" title="Projekt löschen" aria-label="Projekt löschen">✕</button>
      </a>`;
    }).join("");
  } catch (e) {
    box.innerHTML = `<div class="empty-home">${esc(e.message)}</div>`;
  }
}

$("projects").addEventListener("click", async e => {
  const b = e.target.closest("[data-del]");
  if (!b) return;
  e.preventDefault();
  if (!await UI.confirm(`„${b.dataset.name}“ wird mit allen Vokabeln und dem Fortschritt gelöscht.`, { title: "Projekt löschen?", ok: "Löschen", danger: true })) return;
  try { await api("delete", { p: b.dataset.del }); toast("Projekt gelöscht"); loadProjects(); }
  catch (err) { toast(err.message); }
});

async function create(name, sample = false) {
  const langA = $("newA").value, langB = $("newB").value;
  if (!sample && langA === langB) return toast("Bitte zwei verschiedene Sprachen wählen.");
  try {
    const { project } = await api("create", { name, sample, langA, langB });
    location.href = "?p=" + encodeURIComponent(project.id) + (sample ? "" : "&import=1");
  } catch (e) { toast(e.message, 3000); }
}

$("createForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("newName").value.trim();
  if (name) create(name);
});
$("sampleBtn").onclick = () => create("Beispiel: Technical Milestones", true);

$("showCode").onclick = async () => {
  const box = $("codeBox");
  if (!box.hidden) { box.hidden = true; return; }
  try {
    const { code } = await api("device_code");
    box.textContent = code; box.hidden = false;
  } catch (e) { toast(e.message); }
};

$("linkForm").addEventListener("submit", async e => {
  e.preventDefault();
  const code = $("linkCode").value.trim();
  if (!code) return;
  if (!await UI.confirm("Die Projekte von diesem Gerät werden mitgenommen.", { title: "Geräte verbinden?", ok: "Verbinden" })) return;
  try { await api("device_link", { code }); toast("Verbunden!"); $("linkCode").value = ""; $("codeBox").hidden = true; loadProjects(); }
  catch (err) { toast(err.message, 3500); }
});

loadProjects();

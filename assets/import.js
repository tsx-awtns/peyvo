// SPDX-License-Identifier: Apache-2.0
"use strict";

const Importer = (() => {
  const VENDOR = "assets/vendor/";
  let pdfjsLib = null;
  let ocrWorker = null;
  let busy = false;
  let rows = [];
  let sourceName = "";
  let fileHash = "";
  async function sha256(file) {
    try {
      const d = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (e) { return ""; }
  }

  const dlg = () => $("impDlg");
  function step(name) {
    for (const s of ["impStart", "impWork", "impReview"]) $(s).hidden = s !== name;
    dlg().dataset.lock = name === "impWork" ? "1" : "0";
  }
  function status(text, pct = null) {
    $("impStatus").textContent = text;
    if (pct !== null) $("impBar").style.width = Math.max(2, Math.min(100, pct)) + "%";
  }
  function open() {
    if (busy) { dlg().showModal(); return; }
    $("impFile").value = ""; $("impText").value = "";
    step("impStart");
    dlg().showModal();
  }

  function initUI() {
    const drop = $("drop");
    $("impFile").addEventListener("change", e => handleFiles([...e.target.files]));
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", e => handleFiles([...e.dataTransfer.files]));
    $("pasteToggle").onclick = () => {
      const box = $("pasteBox"), open = box.hidden;
      box.hidden = !open; $("pasteToggle").setAttribute("aria-expanded", String(open));
      if (open) $("impText").focus();
    };
    $("impTextBtn").onclick = () => {
      const t = $("impText").value.trim();
      if (!t) return;
      sourceName = "Eingefügter Text"; fileHash = "";
      const lines = t.split(/\r?\n/).map(l => ({ cells: [l] }));
      showReview(parseRows(lines), "Text", "Eingefügter Text");
    };
    $("impSwap").onclick = () => { readTable(); rows.forEach(r => { [r.en, r.de] = [r.de, r.en]; r.ipa = ""; }); renderTable(); };
    $("impAll").onclick = () => { readTable(); const on = !rows.every(r => r.on); rows.forEach(r => r.on = on); renderTable(); };
    $("impAdd").onclick = () => { readTable(); rows.push({ en: "", de: "", grp: "", ipa: "", on: true }); renderTable(); $("impRows").lastElementChild?.querySelector("input[data-f=en]")?.focus(); };
    $("impBack").onclick = () => { $("impFile").value = ""; step("impStart"); };
    $("impSave").onclick = save;
    $("impRows").addEventListener("change", e => {
      if (e.target.type === "checkbox") e.target.closest("tr").classList.toggle("off", !e.target.checked);
    });
    $("impRows").addEventListener("click", e => {
      const i = e.target.dataset.del; if (i === undefined) return;
      readTable(); rows.splice(+i, 1); renderTable();
    });
    dlg().addEventListener("cancel", e => { if (busy) e.preventDefault(); });
  }

  async function handleFiles(files) {
    if (!files.length || busy) return;
    busy = true; step("impWork"); status("Lese Datei …", 2);
    const all = []; const kinds = []; const notes = [];
    fileHash = files.length === 1 ? await sha256(files[0]) : "";
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const pre = files.length > 1 ? `Datei ${i + 1}/${files.length}: ` : "";
        const res = await extract(f, (t, p) => status(pre + t, p == null ? null : (i + p / 100) / files.length * 100));
        kinds.push(res.kind);
        if (res.note) notes.push(res.note);
        const words = parseRows(res.rows, res.mode);
        if (files.length > 1) words.forEach(w => { if (!w.grp) w.grp = baseName(f.name); });
        all.push(...words);
      }
      const name = files.length === 1 ? baseName(files[0].name) : baseName(files[0].name) + " + " + (files.length - 1);
      showReview(dedupe(all), kinds.join(", "), name, notes);
    } catch (e) {
      console.error(e);
      step("impStart");
      toast(e.message || "Die Datei konnte nicht gelesen werden.", 4500);
    } finally {
      busy = false; dlg().dataset.lock = "0";
    }
  }

  function showReview(words, kind, name, notes = []) {
    const have = Importer.existingKeys();
    rows = words.map(w => { const dup = have.has(vocabKey(w.en, w.de)); return { ...w, dup, on: !w.bad && !dup }; });
    $("impList").value = name;
    sourceName = name;
    const lists = Importer.lists();
    const sel = $("impTarget");
    sel.innerHTML = `<option value="">＋ Neue Liste</option>` + lists.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("");
    const sameFile = fileHash ? lists.find(l => (l.hashes || []).includes(fileHash)) : null;
    sel.value = sameFile ? sameFile.id : "";
    $("impListWrap").hidden = !!sel.value;
    sel.onchange = () => { $("impListWrap").hidden = !!sel.value; };
    const [la, lb] = Importer.langs();
    document.querySelectorAll("#impDlg .hA").forEach(e => e.textContent = langName(la));
    document.querySelectorAll("#impDlg .hB").forEach(e => e.textContent = langName(lb));
    $("impSwap").textContent = `⇄ ${langName(la)} und ${langName(lb)} tauschen`;
    const dups = rows.filter(r => r.dup).length;
    const warn = rows.filter(r => r.warn && !r.dup).length;
    let info = rows.length
      ? `<b>${rows.length} Vokabeln erkannt</b> <span class="muted">(${esc(kind)})</span>. Bitte kurz prüfen – du kannst alles direkt in der Tabelle ändern.`
      : `<span class="warn"><b>Keine Vokabeln erkannt.</b></span> Du kannst Zeilen von Hand hinzufügen oder eine andere Datei probieren.`;
    if (sameFile) info += `<br><span class="dup">Diese Datei hast du schon in „${esc(sameFile.name)}“ hochgeladen.</span>`;
    if (dups) info += `<br><span class="dup">${dups} ${dups === 1 ? "Vokabel ist" : "Vokabeln sind"} schon im Projekt – abgewählt und werden nicht doppelt gespeichert.</span>`;
    if (warn) info += `<br><span class="warn">⚠ ${warn} ${warn === 1 ? "Zeile ist" : "Zeilen sind"} unsicher und markiert.</span>`;
    notes.forEach(n => info += `<br><span class="muted">${esc(n)}</span>`);
    $("impInfo").innerHTML = info;
    renderTable();
    step("impReview");
  }

  function renderTable() {
    $("impRows").innerHTML = rows.map((r, i) => `
      <tr class="${r.on ? "" : "off"}${r.dup ? " dupe" : ""}" data-i="${i}">
        <td class="chk"><input type="checkbox" ${r.on ? "checked" : ""} title="${r.dup ? "Schon im Projekt" : r.warn ? "Unsicher erkannt – bitte prüfen" : "Übernehmen"}"></td>
        <td class="pair">
          <input value="${esc(r.en)}" data-f="en" placeholder="${esc(langName(Importer.langs()[0]))}" class="en" dir="auto" ${r.warn && !r.dup ? 'style="color:var(--bad)"' : ""}>
          <input value="${esc(r.de)}" data-f="de" placeholder="${esc(langName(Importer.langs()[1]))}" dir="auto">
          <input value="${esc(r.grp)}" data-f="grp" placeholder="–" class="g">
        </td>
        <td class="x"><button type="button" data-del="${i}" aria-label="Zeile löschen">✕</button></td>
      </tr>`).join("");
    updateSaveBtn();
  }
  function readTable() {
    $("impRows").querySelectorAll("tr").forEach(tr => {
      const r = rows[+tr.dataset.i]; if (!r) return;
      tr.querySelectorAll("input[data-f]").forEach(inp => r[inp.dataset.f] = inp.value);
      r.on = tr.querySelector("input[type=checkbox]").checked;
    });
  }
  function updateSaveBtn() {
    const n = rows.filter(r => r.on).length;
    $("impSave").textContent = n ? `${n} Vokabeln übernehmen` : "Übernehmen";
    $("impSave").disabled = !n;
  }
  document.addEventListener("change", e => { if (e.target.closest && e.target.closest("#impRows")) { readTable(); updateSaveBtn(); } });

  async function save() {
    readTable();
    const words = rows.filter(r => r.on && r.en.trim() && r.de.trim())
      .map(r => ({ en: r.en.trim(), de: r.de.trim(), grp: r.grp.trim(), ipa: r.ipa || "" }));
    if (!words.length) return toast("Keine Vokabeln ausgewählt.");
    const btn = $("impSave"); btn.disabled = true;
    try {
      await Importer.onSave({ target: $("impTarget").value, list: $("impList").value.trim() || sourceName, words, source: sourceName, hash: fileHash });
      dlg().close();
    } catch (e) { toast(e.message, 4000); }
    finally { btn.disabled = false; }
  }

  const baseName = n => n.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

  async function extract(file, prog) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const type = file.type || "";
    if (file.size > 80 * 1024 * 1024) throw new Error("Die Datei ist zu groß (max. 80 MB).");

    if (ext === "pdf" || type === "application/pdf") return extractPDF(file, prog);
    if (["docx", "docm", "dotx"].includes(ext)) return extractDOCX(file, prog);
    if (["xlsx", "xlsm"].includes(ext)) return extractXLSX(file, prog);
    if (["pptx", "pptm"].includes(ext)) return extractPPTX(file, prog);
    if (["odt", "ods", "odp"].includes(ext)) return extractODF(file, prog, ext);
    if (["csv", "tsv"].includes(ext)) return extractCSV(file, prog, ext);
    if (["txt", "text", "md"].includes(ext) || type.startsWith("text/plain")) return extractTXT(file, prog);
    if (["html", "htm"].includes(ext)) return extractHTML(file, prog);
    if (type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif"].includes(ext)) return extractImage(file, prog);
    if (["doc", "xls", "ppt", "rtf"].includes(ext))
      throw new Error(`Das alte Format .${ext} wird nicht unterstützt. Bitte in Word/Excel/PowerPoint als .${ext === "rtf" ? "docx" : ext + "x"} speichern und erneut hochladen.`);
    throw new Error(`Dateityp „.${ext}“ wird nicht unterstützt.`);
  }

  async function decodeText(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, ""); }
    catch (e) { return new TextDecoder("windows-1252").decode(buf); }
  }

  async function extractTXT(file, prog) {
    prog("Lese Text …", 30);
    const text = await decodeText(file);
    return { rows: text.split(/\r?\n/).map(l => ({ cells: [l] })), mode: "lines", kind: "Text" };
  }

  async function extractCSV(file, prog, ext) {
    prog("Lese Tabelle …", 30);
    const text = await decodeText(file);
    const sample = text.split(/\r?\n/).slice(0, 30).join("\n");
    const delims = ext === "tsv" ? ["\t"] : [";", "\t", ",", "|"];
    const delim = delims.map(d => [d, (sample.match(new RegExp(d === "|" ? "\\|" : d, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    return { rows: parseCSV(text, delim).map(c => ({ cells: c })), mode: "table", kind: "CSV" };
  }
  function parseCSV(text, d) {
    const out = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"' && cur === "") q = true;
      else if (ch === d) { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); out.push(row); row = []; cur = "";
      } else cur += ch;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out;
  }

  async function extractHTML(file, prog) {
    prog("Lese Webseite …", 30);
    const doc = new DOMParser().parseFromString(await decodeText(file), "text/html");
    const out = [];
    doc.querySelectorAll("script,style,noscript").forEach(n => n.remove());
    const walk = node => {
      for (const el of node.children) {
        const tag = el.tagName.toLowerCase();
        if (tag === "table") {
          el.querySelectorAll("tr").forEach(tr => out.push({ cells: [...tr.children].map(td => td.textContent) }));
        } else if (/^h[1-6]$/.test(tag)) out.push({ cells: [el.textContent], kind: "heading" });
        else if (["p", "li", "dt", "dd", "pre"].includes(tag)) el.textContent.split(/\n/).forEach(l => out.push({ cells: [l] }));
        else walk(el);
      }
    };
    walk(doc.body);
    return { rows: out, mode: "mixed", kind: "HTML" };
  }

  async function openZip(file) {
    if (!window.JSZip) throw new Error("Bibliothek zum Entpacken fehlt (assets/vendor/jszip.min.js).");
    try { return await JSZip.loadAsync(await file.arrayBuffer(), { checkCRC32: false }); }
    catch (e) { throw new Error("Die Datei ist beschädigt oder kein gültiges Office-Dokument."); }
  }
  const xml = s => new DOMParser().parseFromString(s, "application/xml");
  const ln = n => n.localName || n.nodeName.replace(/^.*:/, "");
  function* elems(node) { for (const c of node.childNodes) if (c.nodeType === 1) yield c; }
  function descText(node, skip = () => false) {
    let s = "";
    for (const c of node.childNodes) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1) continue;
      const n = ln(c);
      if (skip(n)) continue;
      if (n === "t") s += c.textContent;
      else if (n === "tab") s += "\t";
      else if (n === "br" || n === "cr" || n === "line-break") s += "\n";
      else if (n === "s") s += " ".repeat(+(c.getAttribute("text:c") || 1));
      else if (n === "instrText" || n === "delText" || n === "rPh") continue;
      else s += descText(c, skip);
    }
    return s;
  }

  async function zipImages(zip, prefix, prog, from, to) {
    const files = Object.keys(zip.files).filter(n => n.startsWith(prefix) && /\.(png|jpe?g|gif|bmp|webp|tiff?)$/i.test(n));
    const big = [];
    for (const n of files) {
      const blob = await zip.file(n).async("blob");
      if (blob.size > 30000) big.push({ n, blob });
    }
    const pages = [];
    for (let i = 0; i < big.length; i++) {
      const lines = await ocrBlob(big[i].blob, (t, p) => prog(`Bild ${i + 1}/${big.length}: ${t}`, from + (to - from) * (i + p / 100) / big.length));
      pages.push({ lines, ocr: true });
    }
    if (!pages.length) return { rows: [], mode: "lines", count: 0 };
    const res = layoutToRows(pages);
    return { rows: res.rows, mode: res.mode, count: big.length };
  }

  async function extractDOCX(file, prog) {
    prog("Entpacke Word-Datei …", 5);
    const zip = await openZip(file);
    const docFile = zip.file("word/document.xml");
    if (!docFile) throw new Error("In der Word-Datei wurde kein Dokument gefunden.");
    prog("Lese Text und Tabellen …", 15);
    const doc = xml(await docFile.async("string"));
    const out = [];

    const paraText = p => descText(p, n => n === "txbxContent" || n === "pPr");
    const isHeading = p => {
      const st = p.getElementsByTagNameNS("*", "pStyle")[0];
      const v = st ? (st.getAttribute("w:val") || "") : "";
      return /heading|berschrift|title|titel/i.test(v);
    };
    const walk = node => {
      for (const el of elems(node)) {
        const n = ln(el);
        if (n === "tbl") {
          for (const tr of elems(el)) {
            if (ln(tr) !== "tr") continue;
            const cells = [];
            for (const tc of elems(tr)) if (ln(tc) === "tc") {
              cells.push([...tc.getElementsByTagNameNS("*", "p")].map(p => paraText(p)).join(" ").replace(/\t/g, " "));
            }
            out.push({ cells });
          }
        } else if (n === "p") {
          const t = paraText(el);
          t.split("\n").forEach(line => out.push({ cells: [line], kind: isHeading(el) ? "heading" : undefined }));
          for (const tb of el.getElementsByTagNameNS("*", "txbxContent")) walk(tb);
        } else if (n !== "txbxContent") walk(el);
      }
    };
    walk(doc.documentElement);

    let words = parseRows(out, "mixed");
    let note = "";
    if (words.length < 3) {
      prog("Kaum Text gefunden – lese Bilder im Dokument (Texterkennung) …", 25);
      const img = await zipImages(zip, "word/media/", prog, 25, 98);
      if (!img.count) return { rows: out, mode: "mixed", kind: "Word", note: "Das Dokument enthält kaum Text und keine lesbaren Bilder." };
      note = `Text aus ${img.count} Bild(ern) per Texterkennung gelesen – bitte genau prüfen.`;
      return { rows: img.rows, mode: img.mode, kind: "Word, Texterkennung", note };
    }
    return { rows: out, mode: "mixed", kind: "Word" };
  }

  async function extractPPTX(file, prog) {
    prog("Entpacke PowerPoint …", 5);
    const zip = await openZip(file);
    const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    const out = [];
    for (let i = 0; i < slides.length; i++) {
      prog(`Folie ${i + 1}/${slides.length} …`, 10 + 60 * i / slides.length);
      const d = xml(await zip.file(slides[i]).async("string"));
      const tables = [...d.getElementsByTagNameNS("*", "tbl")];
      for (const tbl of tables) {
        for (const tr of tbl.getElementsByTagNameNS("*", "tr")) {
          out.push({ cells: [...tr.getElementsByTagNameNS("*", "tc")].map(tc => [...tc.getElementsByTagNameNS("*", "t")].map(t => t.textContent).join(" ")) });
        }
      }
      for (const p of d.getElementsByTagNameNS("*", "p")) {
        if (ln(p.parentNode) !== "txBody") continue;
        let inTable = false; for (let a = p.parentNode; a; a = a.parentNode) if (a.nodeType === 1 && ln(a) === "tbl") { inTable = true; break; }
        if (inTable) continue;
        out.push({ cells: [[...p.getElementsByTagNameNS("*", "t")].map(t => t.textContent).join("")] });
      }
    }
    if (parseRows(out, "mixed").length < 3) {
      const img = await zipImages(zip, "ppt/media/", prog, 70, 98);
      if (img.count) return { rows: img.rows, mode: img.mode, kind: "PowerPoint, Texterkennung", note: "Text aus Bildern per Texterkennung gelesen – bitte genau prüfen." };
    }
    return { rows: out, mode: "mixed", kind: "PowerPoint" };
  }

  async function extractXLSX(file, prog) {
    prog("Entpacke Excel-Datei …", 5);
    const zip = await openZip(file);
    const shared = [];
    const ss = zip.file("xl/sharedStrings.xml");
    if (ss) {
      const d = xml(await ss.async("string"));
      for (const si of d.getElementsByTagNameNS("*", "si")) shared.push(descText(si, n => n === "rPh"));
    }
    const wb = xml(await zip.file("xl/workbook.xml").async("string"));
    const rels = xml(await zip.file("xl/_rels/workbook.xml.rels").async("string"));
    const relMap = {};
    for (const r of rels.getElementsByTagNameNS("*", "Relationship")) relMap[r.getAttribute("Id")] = r.getAttribute("Target");
    const sheets = [...wb.getElementsByTagNameNS("*", "sheet")].map(s => {
      const rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      let t = relMap[rid] || ""; t = t.replace(/^\/?xl\//, "").replace(/^\//, "");
      return { name: s.getAttribute("name"), path: "xl/" + t, hidden: s.getAttribute("state") === "hidden" };
    }).filter(s => !s.hidden && zip.file(s.path));
    const out = [];
    const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ""); let n = 0; if (m) for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
    for (let i = 0; i < sheets.length; i++) {
      prog(`Tabellenblatt ${i + 1}/${sheets.length} …`, 15 + 80 * i / sheets.length);
      if (sheets.length > 1) out.push({ cells: [sheets[i].name], kind: "heading" });
      const d = xml(await zip.file(sheets[i].path).async("string"));
      for (const r of d.getElementsByTagNameNS("*", "row")) {
        const cells = [];
        for (const c of r.getElementsByTagNameNS("*", "c")) {
          const idx = colIdx(c.getAttribute("r")); if (idx < 0 || idx > 30) continue;
          const t = c.getAttribute("t");
          const v = c.getElementsByTagNameNS("*", "v")[0];
          let val = "";
          if (t === "s") val = shared[+(v ? v.textContent : -1)] || "";
          else if (t === "inlineStr") val = descText(c);
          else if (t === "b") val = v && v.textContent === "1" ? "WAHR" : "FALSCH";
          else val = v ? v.textContent : "";
          while (cells.length < idx) cells.push("");
          cells[idx] = val;
        }
        if (cells.some(x => String(x).trim())) out.push({ cells });
      }
    }
    return { rows: out, mode: "table", kind: "Excel" };
  }

  async function extractODF(file, prog, ext) {
    prog("Entpacke OpenDocument …", 5);
    const zip = await openZip(file);
    const c = zip.file("content.xml");
    if (!c) throw new Error("Ungültige OpenDocument-Datei.");
    const d = xml(await c.async("string"));
    const out = [];
    const walk = node => {
      for (const el of elems(node)) {
        const n = ln(el);
        if (n === "table") {
          if (ext === "ods") { const nm = el.getAttribute("table:name"); if (nm) out.push({ cells: [nm], kind: "heading" }); }
          for (const tr of el.getElementsByTagNameNS("*", "table-row")) {
            const cells = [];
            for (const tc of elems(tr)) {
              if (!/table-cell/.test(ln(tc))) continue;
              const rep = Math.min(+(tc.getAttribute("table:number-columns-repeated") || 1), 10);
              const txt = [...tc.getElementsByTagNameNS("*", "p")].map(p => descText(p)).join(" ");
              for (let k = 0; k < rep; k++) cells.push(txt);
            }
            if (cells.some(x => x.trim())) out.push({ cells });
          }
        } else if (n === "p" || n === "h") {
          descText(el).split("\n").forEach(l => out.push({ cells: [l], kind: n === "h" ? "heading" : undefined }));
        } else walk(el);
      }
    };
    walk(d.documentElement);
    return { rows: out, mode: ext === "ods" ? "table" : "mixed", kind: ext.toUpperCase() };
  }

  async function loadPdfJs() {
    if (pdfjsLib) return pdfjsLib;
    pdfjsLib = await import(new URL(VENDOR + "pdfjs/pdf.min.js", location.href).href);
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(VENDOR + "pdfjs/pdf.worker.min.js", location.href).href;
    return pdfjsLib;
  }

  async function extractPDF(file, prog) {
    prog("Lade PDF-Leser …", 3);
    const lib = await loadPdfJs();
    const abs = p => new URL(VENDOR + "pdfjs/" + p, location.href).href;
    let pdf, task;
    try {
      task = lib.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        cMapUrl: abs("cmaps/"), cMapPacked: true,
        standardFontDataUrl: abs("standard_fonts/"), wasmUrl: abs("wasm/"),
        isEvalSupported: false
      });
      pdf = await task.promise;
    } catch (e) {
      if (e && e.name === "PasswordException") throw new Error("Die PDF ist mit einem Passwort geschützt.");
      throw new Error("Die PDF konnte nicht geöffnet werden.");
    }
    const pages = [];
    let scanned = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      prog(`Lese Seite ${i}/${pdf.numPages} …`, 5 + 45 * i / pdf.numPages);
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items) {
        if (!("str" in it)) continue;
        const tr = it.transform;
        const size = Math.hypot(tr[2], tr[3]) || it.height || 10;
        const [x, y] = vp.convertToViewportPoint(tr[4], tr[5]);
        const w = it.width * vp.scale;
        items.push({ str: it.str, x, y, w, size });
      }
      const chars = items.reduce((n, it) => n + it.str.trim().length, 0);
      if (chars < 25) {
        scanned++;
        const canvas = document.createElement("canvas");
        const scale = Math.min(3, 2600 / Math.max(vp.width, vp.height));
        const v2 = page.getViewport({ scale });
        canvas.width = Math.floor(v2.width); canvas.height = Math.floor(v2.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: v2 }).promise;
        const lines = await ocrCanvas(canvas, (t, p) => prog(`Seite ${i}/${pdf.numPages} (Scan): ${t}`, 50 + 48 * (i - 1 + p / 100) / pdf.numPages));
        pages.push({ lines, ocr: true });
      } else {
        pages.push({ lines: itemsToLines(items), ocr: false });
      }
      page.cleanup();
    }
    try { await (task.destroy ? task.destroy() : pdf.destroy()); } catch (e) {}
    const res = layoutToRows(pages);
    res.kind = scanned ? (scanned === pages.length ? "PDF-Scan, Texterkennung" : `PDF, ${scanned} Scan-Seite(n)`) : "PDF";
    if (scanned) res.note = "Gescannte Seiten wurden per Texterkennung gelesen – bitte genau prüfen.";
    return res;
  }

  function itemsToLines(items) {
    items = items.filter(it => it.str !== "");
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      if (!it.str.trim()) { continue; }
      let line = null;
      for (let k = lines.length - 1; k >= 0 && k >= lines.length - 4; k--) {
        if (Math.abs(lines[k].y - it.y) <= Math.max(lines[k].size, it.size) * 0.45) { line = lines[k]; break; }
      }
      if (!line) { line = { y: it.y, size: it.size, items: [] }; lines.push(line); }
      line.items.push(it);
      line.size = Math.max(line.size, it.size);
    }
    lines.sort((a, b) => a.y - b.y);
    return lines.map(l => {
      l.items.sort((a, b) => a.x - b.x);
      const chunks = [];
      let cur = null;
      for (const it of l.items) {
        const gap = cur ? it.x - cur.x1 : 0;
        if (!cur || gap > Math.max(l.size * 1.1, 7)) {
          cur = { x0: it.x, x1: it.x + it.w, text: it.str };
          chunks.push(cur);
        } else {
          const needSpace = gap > l.size * 0.12 && !/\s$/.test(cur.text) && !/^\s/.test(it.str);
          cur.text += (needSpace ? " " : "") + it.str;
          cur.x1 = Math.max(cur.x1, it.x + it.w);
        }
      }
      chunks.forEach(c => c.text = c.text.replace(/\s+/g, " ").trim());
      return { y: l.y, size: l.size, chunks: chunks.filter(c => c.text) };
    }).filter(l => l.chunks.length);
  }

  function layoutToRows(pages) {
    if (pages.length >= 2) {
      const freq = {};
      const norm = l => l.chunks.map(c => c.text).join(" ").toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
      pages.forEach(p => new Set(p.lines.map(norm)).forEach(k => freq[k] = (freq[k] || 0) + 1));
      const lim = Math.max(2, Math.ceil(pages.length * 0.5));
      pages.forEach(p => p.lines = p.lines.filter(l => (freq[norm(l)] || 0) < lim || norm(l).length < 3));
    }

    const ipaLike = t => /\S\s*[\[|\/][^\[\]\/]{1,45}[\]\/|]\s*\S/.test(t);
    let allN = 0, entN = 0;
    pages.forEach(p => p.lines.forEach(l => l.chunks.forEach(c => { allN++; if (ipaLike(c.text)) entN++; })));
    if (entN >= 6 && entN >= allN * 0.3) {
      const out = [];
      pages.forEach((p, pi) => {
        const size = median(p.lines.map(l => l.size)) || 10;
        const xs = [];
        p.lines.forEach(l => l.chunks.forEach(c => { if (ipaLike(c.text)) xs.push(c.x0); }));
        xs.sort((a, b) => a - b);
        const cl = [];
        for (const x of xs) {
          const last = cl[cl.length - 1];
          if (last && x - last.max <= size * 3) { last.max = x; last.n++; } else cl.push({ min: x, max: x, n: 1 });
        }
        const cols = cl.filter(c => c.n >= 2).map(c => c.min);
        if (!cols.length) cols.push(0);
        const buckets = cols.map(() => []);
        p.lines.forEach(l => l.chunks.forEach(c => {
          let k = 0;
          for (let j = 0; j < cols.length; j++) if (c.x0 >= cols[j] - size * 2) k = j;
          buckets[k].push({ text: c.text, y: l.y, size: l.size, conf: l.conf, indent: c.x0 > cols[k] + size * 0.9 });
        }));
        buckets.forEach(b => {
          b.sort((a, c) => a.y - c.y);
          let prev = null;
          b.forEach(e => {
            out.push({ cells: [e.text], gap: prev === null ? 99 : (e.y - prev) / (e.size || size), ocr: !!p.ocr, conf: e.conf, gloss: true, indent: e.indent });
            prev = e.y;
          });
          out.push({ cells: [""] });
        });
      });
      return { rows: out, mode: "lines" };
    }

    const xs = [];
    let multi = 0;
    pages.forEach(p => p.lines.forEach(l => { if (l.chunks.length >= 2) { multi++; l.chunks.forEach(c => xs.push(c.x0)); } }));
    xs.sort((a, b) => a - b);
    const clusters = [];
    for (const x of xs) {
      const last = clusters[clusters.length - 1];
      if (last && x - last.max <= 14) { last.max = x; last.sum += x; last.n++; }
      else clusters.push({ min: x, max: x, sum: x, n: 1 });
    }
    const minN = Math.max(3, multi * 0.12);
    const cols = clusters.filter(c => c.n >= minN).map(c => c.min);
    const useCols = cols.length >= 2 && multi >= 3;

    const out = [];
    pages.forEach((p, pi) => {
      let prevY = null;
      p.lines.forEach(l => {
        const gap = prevY === null ? 99 : (l.y - prevY) / (l.size || 10);
        prevY = l.y;
        if (useCols) {
          const cells = cols.map(() => "");
          let stray = false;
          for (const c of l.chunks) {
            let k = 0;
            for (let j = 0; j < cols.length; j++) if (c.x0 >= cols[j] - 12) k = j;
            if (c.x0 < cols[0] - 40) stray = true;
            cells[k] = (cells[k] ? cells[k] + " " : "") + c.text;
          }
          out.push({ cells, gap, size: l.size, page: pi, positional: true, stray, chunks: l.chunks.length, ocr: !!p.ocr, conf: l.conf });
        } else {
          out.push({ cells: [l.chunks.map(c => c.text).join("   ")], parts: l.chunks.map(c => c.text), gap, size: l.size, page: pi, ocr: !!p.ocr, conf: l.conf });
        }
      });
    });
    return { rows: out, mode: useCols ? "positional" : "lines" };
  }

  let ocrLangs = "";
  async function getOcr(prog) {
    const want = [...new Set(Importer.langs().map(c => (LANGS[c] && LANGS[c].ocr) || "eng"))];
    if (ocrWorker && ocrLangs === want.join("+")) return ocrWorker;
    if (ocrWorker) { try { await ocrWorker.terminate(); } catch (e) {} ocrWorker = null; }
    ocrLangs = want.join("+");
    prog("Lade Texterkennung (einmalig, ca. 8 MB) …", 3);
    if (!window.Tesseract) {
      await new Promise((ok, bad) => {
        const s = document.createElement("script");
        s.src = VENDOR + "tesseract/tesseract.min.js";
        s.onload = ok; s.onerror = () => bad(new Error("Texterkennung konnte nicht geladen werden."));
        document.head.appendChild(s);
      });
    }
    const abs = p => new URL(VENDOR + p, location.href).href;
    let fail;
    const failed = new Promise((_, bad) => fail = bad);
    const timer = setTimeout(() => fail(new Error("Die Texterkennung startet nicht. Bitte Seite neu laden und erneut versuchen.")), 120000);
    ocrWorker = await Promise.race([
      Tesseract.createWorker(want, 1, {
        workerPath: abs("tesseract/worker.min.js"),
        corePath: abs("tesseract/core"),
        langPath: abs("tesseract/lang"),
        logger: m => { if (m.status === "recognizing text" && getOcr.cb) getOcr.cb(m.progress); },
        errorHandler: e => fail(new Error("Texterkennung fehlgeschlagen: " + (e && e.message || e)))
      }),
      failed
    ]).finally(() => clearTimeout(timer));
    await ocrWorker.setParameters({ preserve_interword_spaces: "1" });
    return ocrWorker;
  }

  async function blobToCanvas(blob) {
    let bmp;
    try { bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }); }
    catch (e) {
      bmp = await new Promise((ok, bad) => {
        const img = new Image(); img.onload = () => ok(img);
        img.onerror = () => bad(new Error("Das Bild kann dieser Browser nicht öffnen (z. B. HEIC). Bitte als JPG oder PNG speichern."));
        img.src = URL.createObjectURL(blob);
      });
    }
    const w = bmp.width, h = bmp.height;
    const scale = Math.min(1, 3000 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }
  function rotated(src, deg, maxSide) {
    const s = Math.min(1, maxSide / Math.max(src.width, src.height));
    const w = Math.round(src.width * s), h = Math.round(src.height * s);
    const c = document.createElement("canvas");
    const side = deg % 180 === 0;
    c.width = side ? w : h; c.height = side ? h : w;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(deg * Math.PI / 180);
    g.drawImage(src, -w / 2, -h / 2, w, h);
    return c;
  }
  function ocrQuality(data) {
    const words = data.text.split(/\s+/).filter(Boolean);
    if (!words.length) return 0;
    const good = words.filter(w => /^[A-Za-zÄÖÜäöüß][a-zäöüß'’-]{2,}[,.;:]?$/.test(w)).length;
    return (data.confidence || 0) * 0.5 + (good / words.length) * 50;
  }

  async function ocrBlob(blob, prog) { return ocrCanvas(await blobToCanvas(blob), prog); }

  async function ocrCanvas(canvas, prog) {
    const w = await getOcr(prog);
    prog("Prüfe Ausrichtung …", 8);
    let best = { deg: 0, q: -1 };
    for (const deg of [0, 180, 90, 270]) {
      const { data } = await w.recognize(rotated(canvas, deg, 1100));
      const q = ocrQuality(data);
      if (q > best.q) best = { deg, q };
      if (q > 75) break;
    }
    getOcr.cb = p => prog(`Erkenne Text … ${Math.round(p * 100)} %`, 20 + p * 78);
    prog(best.deg ? `Bild ist um ${best.deg}° gedreht – erkenne Text …` : "Erkenne Text …", 20);
    const img = rotated(canvas, best.deg, 3000);
    const { data } = await w.recognize(img, {}, { text: true, blocks: true });
    getOcr.cb = null;
    return ocrToLines(data, img.width);
  }

  function ocrToLines(data, width) {
    const lines = [];
    const blocks = data.blocks || [];
    for (const b of blocks) for (const p of (b.paragraphs || [])) for (const l of (p.lines || [])) {
      const words = (l.words || []).filter(w => w.text && w.text.trim());
      if (!words.length) continue;
      const h = Math.max(8, median(words.map(w => w.bbox.y1 - w.bbox.y0)));
      const chunks = []; let cur = null;
      for (const wd of words) {
        if (!cur || wd.bbox.x0 - cur.x1 > h * 1.6) { cur = { x0: wd.bbox.x0, x1: wd.bbox.x1, text: wd.text }; chunks.push(cur); }
        else { cur.text += " " + wd.text; cur.x1 = wd.bbox.x1; }
      }
      lines.push({ y: l.bbox ? l.bbox.y0 : words[0].bbox.y0, size: h, chunks, conf: l.confidence });
    }
    if (!lines.length && data.text) {
      data.text.split("\n").forEach((t, i) => t.trim() && lines.push({ y: i * 20, size: 14, chunks: [{ x0: 0, x1: 100, text: t }] }));
    }
    return lines;
  }
  const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 0; };

  async function extractImage(file, prog) {
    const lines = await ocrBlob(file, prog);
    const res = layoutToRows([{ lines, ocr: true }]);
    res.kind = "Foto/Scan, Texterkennung";
    res.note = "Per Texterkennung gelesen – bitte genau prüfen.";
    res.ocr = true;
    return res;
  }

  const RE = {
    deArticle: /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|sich)\s/i,
    deWord: /\b(und|oder|mit|für|von|auf|zu|aus|bei|nach|nicht|sehr|eher|lieber|sofort|gleich|etw\.?|jdn\.?|jdm\.?|jmd\.?|etwas|jemand\w*|im|vom|zum|zur|beim)\b/i,
    deSuffix: /(ung|heit|keit|schaft|lich|isch|ieren|igkeit|chen|lein|bar|sam|tät|nis|ige|igen|ern|eln)\b/i,
    umlaut: /[äöüßÄÖÜ]/,
    enStart: /^(to|a|an|the)\s/i,
    enWord: /\b(sth|sb|sb's|something|somebody|of|the|and|with|on|at|by|from|into|your|you|it|is|are|be)\b/i,
    enSuffix: /(ness|ship|ful|ous|ly|ing|ment|ity|ance|ence|able|ible|ive|ise|ize|ed|er)\b/i,
    th: /th|wh|ck\b|ght|oo|ee|ea/i,
    ipa: /[ˈˌːəɪʊʌæɒɔɜɑθðʃʒŋɛɐ]/,
    header: /^(englisch|english|deutsch|german|wort|word|vokabel|vocabulary|übersetzung|translation|bedeutung|meaning|eigene beispiel|beispiel|example|aussprache|pronunciation|lautschrift)\b/i,
    noise: /(©|copyright|www\.|https?:|alle rechte|vervielfältigung|kopiergebühr|druckvorlage|unterrichtsgebrauch|seite \d+|page \d+ of)/i,
    pageNo: /^\s*[-–]?\s*\d{1,4}\s*[-–]?\s*$/
  };

  function lang(t) {
    const [a, b] = Importer.langs();
    return { en: langScore(t, a), de: langScore(t, b) };
  }
  const isIpa = t => /^[\[\/].*[\]\/]$/.test(t.trim()) && (RE.ipa.test(t) || t.length < 30);

  function isNoise(t) {
    t = t.trim();
    return !t || RE.noise.test(t) || RE.pageNo.test(t) || /^[\W_]+$/.test(t);
  }
  const LANG_WORDS = new Set([
    ...Object.values(LANGS).map(l => l.name.toLowerCase()), "kurdisch", "english", "german", "french", "spanish", "italian", "turkish", "kurdish", "arabic",
    "persian", "polish", "russian", "ukrainian", "dutch", "portuguese", "français", "francais", "deutsch", "español", "espanol", "italiano", "türkçe", "kurdî",
    "العربية", "عربي", "فارسی", "polski", "русский", "українська", "nederlands", "português", "nr", "nr.", "no", "no.", "#", "wortart", "seite", "page", "lektion", "unit"]);
  function isHeaderRow(cells) {
    const f = cells.map(c => String(c || "").trim()).filter(Boolean);
    if (f.length < 2) return false;
    const hits = f.filter(c => RE.header.test(c) || LANG_WORDS.has(c.toLowerCase().replace(/[:]$/, ""))).length;
    return hits >= Math.min(2, f.length);
  }
  function bestSplit(t) {
    const w = t.split(/\s+/).filter(Boolean);
    if (w.length < 2 || w.length > 8) return null;
    const [A, B] = Importer.langs();
    let best = null;
    for (let i = 1; i < w.length; i++) {
      const l = w.slice(0, i).join(" "), r = w.slice(i).join(" ");
      const sc = (langScore(l, A) - langScore(l, B)) + (langScore(r, B) - langScore(r, A));
      if (!best || sc > best.sc) best = { a: l, b: r, sc };
    }
    if (best && best.sc > 0.5) return { a: best.a, b: best.b, ipa: "", weak: true };
    if (w.length === 2) return { a: w[0], b: w[1], ipa: "", weak: true };
    return null;
  }
  const tidy = s => String(s || "").replace(/\s+/g, " ").replace(/\s+([,;.)])/g, "$1").replace(/\(\s+/g, "(").replace(/^[•·▪◦\-–*\d.)\s]+(?=\S)/, m => /\d/.test(m) && !/[.)]/.test(m) ? m : "").trim();
  const wc = s => s.split(/\s+/).filter(Boolean).length;

  function splitLine(t, ocr = false) {
    t = t.replace(/\u00a0/g, " ").trim();
    if (!t) return null;
    let m = t.match(/^(.+?)\s*([\[|\/|｜][^\[\]\/]{1,45}[\]\/|])\s*(.+)$/);
    if (m && (RE.ipa.test(m[2]) || /^\[.*\]$/.test(m[2]) || ocr) && wc(m[1]) <= 8) {
      return { a: m[1], b: m[3], ipa: ocr ? "" : m[2].replace(/^[|｜]/, "[").replace(/[|]$/, "]") };
    }
    if (t.includes("\t")) {
      const p = t.split(/\t+/).map(s => s.trim()).filter(Boolean);
      if (p.length >= 2) return twoOf(p);
    }
    for (const sep of [/\s+[–—]\s+/, /\s+-{1,2}>?\s+/, /\s*=\s*/, /\s+→\s+/, /\s*\|\s*/, /\s+:\s+/]) {
      const p = t.split(sep);
      if (p.length === 2 && p[0].trim() && p[1].trim()) return { a: p[0], b: p[1], ipa: "" };
    }
    const gap = t.split(/\s{3,}/).map(s => s.trim()).filter(Boolean);
    if (gap.length >= 2) return twoOf(gap);
    m = t.match(/^([^:;]{1,60})[:;]\s+(.+)$/);
    if (m) return { a: m[1], b: m[2], ipa: "" };
    const scrA = t.match(/^([A-Za-zÀ-ɏ0-9'’()\-.,;\s]+?)\s+([\u0600-\u06FF\u0400-\u04FF].*)$/) || t.match(/^([\u0600-\u06FF\u0400-\u04FF][^A-Za-z]*?)\s+([A-Za-zÀ-ɏ].*)$/);
    if (scrA) return { a: scrA[1], b: scrA[2], ipa: "" };
    for (const code of Importer.langs()) {
      const pr = LANG_PROFILES[code];
      if (!pr || !pr.arts || !pr.arts.length || code === "en") continue;
      const re = new RegExp("^(.+?)\\s+((?:" + pr.arts.join("|") + ")\\s+\\S.*)$", "i");
      m = t.match(re);
      if (m && wc(m[1]) <= 5 && !pr.artRe.test(m[1])) return { a: m[1], b: m[2], ipa: "" };
    }
    return null;
  }
  function joinCont(a, b) {
    a = (a || "").trim(); b = (b || "").trim();
    if (!a) return b;
    if (/[a-zäöüß]-$/.test(a) && /^[a-zäöüß]/.test(b)) return a.slice(0, -1) + b;
    return a + " " + b;
  }
  const GLOSS_HEAD = /^(module|modul|unit|lesson|lektion|chapter|kapitel|teil|part|topic|thema)\b|^[A-Z0-9]{1,2}\s*[|:]\s+\S/i;
  function fallbackSplit(t) {
    if (/\[/.test(t) && !/[\]|)]/.test(t.slice(t.indexOf("[")))) {
      return { a: t.slice(0, t.indexOf("[")), b: "", ipa: "", open: true, weak: true };
    }
    let m = t.match(/^(.+?)\s*[\[(|][^\][)|]{1,45}[\])|]\s*(.+)$/);
    if (m && wc(m[1]) <= 6) return { a: m[1], b: m[2], ipa: "", weak: true };
    const w = t.split(/\s+/);
    for (let i = 1; i < Math.min(w.length, 6); i++) {
      if (/^[A-ZÄÖÜ][a-zäöüß]/.test(w[i])) return { a: w.slice(0, i).join(" "), b: w.slice(i).join(" "), ipa: "", weak: true };
    }
    return null;
  }
  function twoOf(p) {
    let ipa = "";
    const rest = p.filter(x => { if (!ipa && isIpa(x)) { ipa = x; return false; } return true; });
    if (rest.length < 2) return null;
    return { a: rest[0], b: rest[1], ipa };
  }

  function parseRows(input, mode = "mixed") {
    const ocr = input.some(r => r.ocr);
    const items = [];
    let grp = "";
    const positional = mode === "positional";

    let roles = null;
    let roles2 = null;
    const multi = input.filter(r => r.cells && r.cells.filter(c => String(c || "").trim()).length >= 2 && !isHeaderRow(r.cells));
    if (multi.length >= 2) {
      const n = Math.max(...multi.map(r => r.cells.length));
      const score = Array.from({ length: n }, () => ({ en: 0, de: 0, ipa: 0, fill: 0, len: 0, num: 0 }));
      multi.forEach(r => r.cells.forEach((c, i) => {
        c = String(c || "").trim(); if (!c) return;
        const l = lang(c); const s = score[i];
        s.en += l.en; s.de += l.de; s.fill++; s.len += wc(c);
        if (isIpa(c)) s.ipa++;
        if (/^[\d\s.,:)(\/-]+$/.test(c) || /^(n|v|adj|adv|prep|conj|pron|nm|nf|m|f|n\.|v\.|adj\.)$/i.test(c)) s.num++;
      }));
      const cand = score.map((s, i) => ({ i, ...s, avgLen: s.len / Math.max(1, s.fill) }))
        .filter(s => s.fill >= multi.length * 0.3 && s.ipa < s.fill * 0.5 && s.num < s.fill * 0.5 && s.avgLen < 9);
      if (cand.length >= 2) {
        const top = [...cand].sort((x, y) => y.fill - x.fill || x.i - y.i).slice(0, 2).sort((x, y) => x.i - y.i);
        let [a, b] = top;
        const diffA = (a.en - a.de) / a.fill, diffB = (b.en - b.de) / b.fill;
        if (diffB > diffA + 0.3) [a, b] = [b, a];
        const ip = score.findIndex((s, i) => s.ipa >= s.fill * 0.5 && s.fill > 0 && i !== a.i && i !== b.i);
        roles = { a: a.i, b: b.i, ipa: ip };
        if (cand.length >= 4) {
          const byIdx = [...cand].sort((x, y) => x.i - y.i);
          const d = byIdx.map(c => (c.en - c.de) / c.fill);
          const r4 = byIdx.slice(0, 4), d4 = d.slice(0, 4);
          const alt = Math.sign(d4[0]) !== Math.sign(d4[1]) && Math.sign(d4[0]) === Math.sign(d4[2]) && Math.sign(d4[1]) === Math.sign(d4[3]) && d4.every(x => Math.abs(x) > 0.2);
          if (alt) {
            const sw = d4[0] < d4[1];
            roles = { a: (sw ? r4[1] : r4[0]).i, b: (sw ? r4[0] : r4[1]).i, ipa: -1 };
            roles2 = { a: (sw ? r4[3] : r4[2]).i, b: (sw ? r4[2] : r4[3]).i };
          }
        }
      }
    }

    let rowGap = 0;
    if (positional && roles) {
      const gaps = input.filter(r => r.positional && r.gap < 20 && (r.cells[roles.a] || "").trim() && (r.cells[roles.b] || "").trim()).map(r => r.gap);
      rowGap = median(gaps);
    }
    const nCols = positional && input[0] ? input[0].cells.length : 0;

    const single = input.filter(r => r.cells && r.cells.filter(c => String(c || "").trim()).length === 1);
    const pairRatio = single.length ? single.filter(r => splitLine(String(r.cells.find(c => String(c || "").trim())), r.ocr)).length / single.length : 0;

    let last = null, wasHeading = false;
    for (let idx = 0; idx < input.length; idx++) {
      const r = input[idx];
      if (last) wasHeading = false;
      const cells = (r.cells || []).map(c => String(c ?? "").replace(/\u00a0/g, " "));
      const filled = cells.map(c => c.trim()).filter(Boolean);
      if (!filled.length) { if (!positional) last = null; continue; }
      const joined = filled.join(" ");
      if (isNoise(joined) || (filled.length === 1 && isNoise(filled[0]))) continue;
      if (isHeaderRow(cells)) { last = null; continue; }

      if (r.kind === "heading") { grp = tidy(joined).slice(0, 100); last = null; continue; }

      if (roles && filled.length >= 1 && (r.positional || filled.length >= 2)) {
        const a = (cells[roles.a] || "").trim(), b = (cells[roles.b] || "").trim();
        const ipa = roles.ipa >= 0 ? (cells[roles.ipa] || "").trim() : "";
        if (r.positional && a && b && last && rowGap >= 1.7 && r.gap < rowGap * 0.7) {
          last.a = joinCont(last.a, a); last.b = joinCont(last.b, b); continue;
        }
        if (a && b) {
          let aa = a, ii = ipa;
          const mi = a.match(/^(.+?)\s*(\[[^\]]+\]|\/[^\/]+\/)$/);
          if (mi && !ii) { aa = mi[1]; ii = mi[2]; }
          const odd = r.positional && r.chunks > nCols + 1;
          last = { a: aa, b, ipa: ii, grp, odd };
          items.push(last);
          if (roles2) {
            const a2 = (cells[roles2.a] || "").trim(), b2 = (cells[roles2.b] || "").trim();
            if (a2 && b2) items.push({ a: a2, b: b2, ipa: "", grp });
          }
          continue;
        }
        if (r.positional) {
          const tight = r.gap < 1.6;
          if (last && tight && (a || b) && !(a && b)) {
            if (a) last.a = joinCont(last.a, a); else last.b = joinCont(last.b, b);
            continue;
          }
          if (a && !b && filled.length === 1 && wc(a) <= 9 && !/^[a-z(]/.test(a)) {
            grp = tidy(a).replace(/:$/, ""); last = null; continue;
          }
          if (filled.length === 1) {
            const sp = splitLine(filled[0], r.ocr);
            if (sp) { last = { ...sp, grp }; items.push(last); }
            continue;
          }
          last = null; continue;
        }
      }

      if (r.gloss) {
        const t0 = filled.join(" ").trim();
        if (r.indent && last) {
          let t = t0;
          if (last.open) { const k = t.search(/[\]|)]/); if (k >= 0) t = t.slice(k + 1); last.open = false; }
          last.b = joinCont(last.b, t); continue;
        }
        if (GLOSS_HEAD.test(t0)) { grp = tidy(t0).replace(/^[A-Z0-9]{1,2}\s*[|:]\s*/, ""); last = null; continue; }
        const sp = splitLine(t0, true) || fallbackSplit(t0);
        if (sp) { last = { ...sp, grp, conf: r.conf }; items.push(last); }
        else last = null;
        continue;
      }

      const parts = r.parts && r.parts.length > 1 ? r.parts : null;
      if (parts) {
        const sp = parts.map(p => splitLine(p, r.ocr || ocr));
        if (sp.filter(Boolean).length >= 2 && sp.every(Boolean)) {
          sp.forEach(s => items.push({ ...s, grp, conf: r.conf }));
          last = items[items.length - 1]; continue;
        }
      }
      const text = filled.length >= 2 ? filled.join("\t") : filled[0];
      const sp = splitLine(text, r.ocr || ocr);
      if (sp && !(r.ocr && /^[A-Z]\s*\|/.test(text))) { last = { ...sp, grp, conf: r.conf }; items.push(last); continue; }

      const t = tidy(text);
      if (pairRatio > 0.5 && r.gap === undefined && r.kind !== "heading") {
        const bs = bestSplit(t);
        if (bs) { last = { ...bs, grp }; items.push(last); continue; }
      }
      if (last && /^[a-zäöü(;,]/.test(t) && wc(t) <= 6 && r.gap !== undefined && r.gap < 1.8) {
        last.b = joinCont(last.b, t); continue;
      }
      if (wc(t) <= 10 && t.length <= 80 && !/[.!?]$/.test(t)) {
        if (!last && wasHeading && r.gap !== undefined && r.gap < 1.8 && /^[a-z“"(]/.test(t)) grp = (grp + " " + t).slice(0, 100);
        else grp = t.replace(/:$/, "");
        last = null; wasHeading = true; continue;
      }
      last = null;
    }

    const sc = it => { const la = lang(it.a), lb = lang(it.b); return (la.de - la.en) - (lb.de - lb.en); };
    const total = items.reduce((n, it) => n + sc(it), 0) / Math.max(1, items.length);
    const seg = {};
    items.forEach(it => { const k = it.grp || ""; (seg[k] = seg[k] || { s: 0, n: 0 }); seg[k].s += sc(it); seg[k].n++; });
    const flipOf = {};
    for (const [k, v] of Object.entries(seg)) {
      const avg = v.s / v.n;
      flipOf[k] = roles ? avg > 1.0 : (avg > 0.25 || (Math.abs(avg) <= 0.25 && total > 0.25));
    }

    return items.map(it => {
      const flip = flipOf[it.grp || ""];
      let en = tidy(flip ? it.b : it.a), de = tidy(flip ? it.a : it.b);
      en = en.replace(/\s*\[[^\]]*$/, "").replace(/^[\-–•·*]\s*/, "").replace(/[\s:;,\[(|'‘’]+$/, "");
      de = de.replace(/^[\-–•·*]\s*/, "").replace(/^[\])|:;,.'‚’‘+*\s]+/, "");
      const ipa = (it.ipa || "").trim();
      const le = lang(en), ld = lang(de);
      const conf = it.conf === undefined ? 100 : it.conf;
      const warn = it.odd || it.weak || conf < 72 || (le.de - le.en > 2 && ld.en - ld.de > 2) || wc(en) > 10 || wc(de) > 14 || /[{}<>@#$%^*_=~]/.test(en + de);
      const bad = it.odd || conf < 25 || (it.weak && conf < 75) || !en || !de || en.toLowerCase() === de.toLowerCase() || /^\d+$/.test(en) || wc(en) > 16 || wc(de) > 20;
      return { en, de, ipa: ipa.startsWith("[") || ipa.startsWith("/") ? ipa : "", grp: (it.grp || "").slice(0, 100), warn, bad };
    }).filter(w => w.en && w.de);
  }

  function dedupe(words) {
    const seen = new Set(); const out = [];
    for (const w of words) {
      const k = w.en.toLowerCase() + "|" + w.de.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k); out.push(w);
    }
    return out;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUI);
  else initUI();

  return { open, onSave: async () => {}, langs: () => ["en", "de"], lists: () => [], existingKeys: () => new Set(), _test: { parseRows, splitLine, lang, layoutToRows, itemsToLines, extract } };
})();

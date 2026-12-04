// Start, Darstellung und Bedienung

import { $, toast } from "./util.js";
import {
  state, profiles, checkable, roomByName, hasOpenIssue, currentRun, checkInRun,
  loadChecks, clearChecks, addChecks, markFixed, endRun,
} from "./model.js";
import { useCachedDevices, loadDeviceList, exportBackup, importBackup } from "./excel.js";
import { buildReport, saveReportFile } from "./report.js";
import * as V from "./views.js";

const VERSION = "3.0";

/* ---------- Darstellung ---------- */

function render() {
  const loggedIn = state.person && profiles()[state.person];
  $("#tabs").hidden = !loggedIn;
  $("#profileChip").hidden = !loggedIn;
  $("#profileChip").textContent = state.person || "";

  if (!loggedIn) {
    $("#view").innerHTML = V.viewProfiles();
    $("#overlay").innerHTML = "";
    return;
  }

  const views = {
    rooms: () => (state.room ? V.viewRoom() : V.viewRooms()),
    issues: V.viewIssues,
    overview: V.viewOverview,
    settings: () => V.viewSettings(VERSION),
  };
  $("#view").innerHTML = views[state.tab]();

  document.querySelectorAll("nav.tabs button").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === state.tab ? "page" : "false"));
  const myIssues = checkable().filter((d) => d.pruefer === state.person && hasOpenIssue(d.nr)).length;
  $("#issueCount").innerHTML = myIssues ? `<span class="count">${myIssues}</span>` : "";

  const ui = state.ui;
  $("#overlay").innerHTML = ui.report != null ? V.reportSheet(ui.report) : ui.device != null ? V.deviceSheet(ui.device) : "";
}

/** Zustand ändern und neu zeichnen. */
function update(fn) { fn(); render(); }
const resetRoomUi = () => { state.ui = {}; };

/* ---------- Aktionen (data-act="…") ---------- */

const actions = {
  // Profil
  profiles: () => update(() => { state.person = null; state.room = null; resetRoomUi(); }),
  pickProfile: (el) => update(() => { state.person = el.dataset.p; state.tab = "rooms"; state.room = null; resetRoomUi(); }),
  reload: async () => { await loadDeviceList(); render(); if (!state.loadError) toast(`${state.devices.length} iPads geladen`); },

  // Räume
  showMine: () => update(() => (state.showAll = false)),
  showAll: () => update(() => (state.showAll = true)),
  openRoom: (el) => { update(() => { state.room = el.dataset.room; resetRoomUi(); }); scrollTo(0, 0); },
  closeRoom: () => update(() => { state.room = null; resetRoomUi(); }),

  // Alle restlichen OK
  allOk: () => update(() => (state.ui.confirmAllOk = true)),
  allOkNo: () => update(() => (state.ui.confirmAllOk = false)),
  allOkYes: () => {
    const run = currentRun();
    const list = roomByName(state.room).devices.filter((d) => !(run && checkInRun(d.nr, run)) && !hasOpenIssue(d.nr));
    update(() => { addChecks(list.map((d) => ({ nr: d.nr }))); state.ui.confirmAllOk = false; });
    toast(`${list.length} iPads als OK gespeichert`);
  },

  // Mehrfachauswahl
  selectStart: () => update(() => (state.ui = { select: { picked: {}, status: { fehlt: false, kabel: false, buchse: false, geraet: false } } })),
  selectCancel: () => update(resetRoomUi),
  togglePick: (el) => update(() => {
    const p = state.ui.select.picked, nr = Number(el.dataset.nr);
    if (p[nr]) delete p[nr]; else p[nr] = true;
  }),
  selectAllOpen: () => update(() => {
    const run = currentRun(), sel = state.ui.select;
    const open = roomByName(state.room).devices.filter((d) => !(run && checkInRun(d.nr, run)));
    const allPicked = open.length && open.every((d) => sel.picked[d.nr]);
    sel.picked = allPicked ? {} : Object.fromEntries(open.map((d) => [d.nr, true]));
  }),
  selectToggle: (el) => update(() => toggleStatus(state.ui.select.status, el.dataset.k)),
  selectSave: () => {
    const { picked, status: f } = state.ui.select, nrs = Object.keys(picked).map(Number);
    if (!nrs.length) return;
    update(() => { addChecks(nrs.map((nr) => ({ nr, vorhanden: !f.fehlt, kabel: f.kabel, buchse: f.buchse, geraet: f.geraet }))); resetRoomUi(); });
    toast(`${nrs.length} ${nrs.length === 1 ? "iPad" : "iPads"} ${f.fehlt ? "als fehlend" : V.anyIssue(f) ? "mit Mangel" : "als OK"} gespeichert`);
  },

  // Einzelnes iPad
  openDevice: (el) => update(() => { state.ui.device = Number(el.dataset.nr); state.ui.form = null; }),
  closeSheet: (el, e) => {
    if (el.classList.contains("scrim") && e.target !== el) return; // Klick innerhalb des Sheets
    update(() => { state.ui.device = null; state.ui.form = null; });
  },
  formToggle: (el) => update(() => { keepNote(); toggleStatus(state.ui.form, el.dataset.k); }),
  saveDevice: () => {
    keepNote();
    const nr = state.ui.device, f = state.ui.form;
    update(() => { addChecks([{ nr, vorhanden: !f.fehlt, kabel: f.kabel, buchse: f.buchse, geraet: f.geraet, bem: f.bem.trim() }]); state.ui.device = null; state.ui.form = null; });
    toast(`iPad ${nr} gespeichert`);
  },

  // Mängel
  issuesMine: () => update(() => (state.issuesMine = true)),
  issuesAll: () => update(() => (state.issuesMine = false)),
  markFixed: (el) => { const nr = Number(el.dataset.nr); update(() => markFixed(nr)); toast(`iPad ${nr} als behoben markiert`); },

  // Bericht & Durchgang
  openReport: () => update(() => { state.ui.report = buildReport(currentRun()); state.ui.confirmEnd = false; }),
  closeReport: () => update(() => (state.ui.report = null)),
  copyReport: () => {
    navigator.clipboard.writeText(state.ui.report).then(() => toast("Text kopiert"), selectReportText);
  },
  shareReport: () => navigator.share?.({ title: "iPad-Wartung", text: state.ui.report }).catch(() => {}),
  saveReport: () => saveReportFile(state.ui.report, state.person),
  end: () => update(() => (state.ui.confirmEnd = true)),
  endNo: () => update(() => (state.ui.confirmEnd = false)),
  endYes: () => { update(() => { endRun(); state.ui = {}; }); toast("Durchgang beendet"); },

  // Sicherung
  backup: async () => {
    try { if (await exportBackup()) { render(); toast("Sicherung erstellt"); } }
    catch (e) { state.loadError = "Sicherung fehlgeschlagen: " + e.message; render(); }
  },
  restore: () => { const f = $("#fileInput"); f.value = ""; f.click(); },
  wipe: () => update(() => (state.ui.confirmWipe = true)),
  wipeNo: () => update(() => (state.ui.confirmWipe = false)),
  wipeYes: () => { update(() => { clearChecks(); state.ui = {}; }); toast("Prüfungen gelöscht"); },
};

function toggleStatus(f, key) {
  f[key] = !f[key];
  if (key === "fehlt" && f.fehlt) f.kabel = f.buchse = f.geraet = false;
}
function keepNote() { const t = $("#note"); if (t && state.ui.form) state.ui.form.bem = t.value; }
function selectReportText() {
  const el = $("#reportText"); if (!el) return;
  const r = document.createRange(); r.selectNodeContents(el);
  getSelection().removeAllRanges(); getSelection().addRange(r);
  toast("Text markiert – jetzt kopieren");
}

/* ---------- Ereignisse ---------- */

document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tab]");
  if (tab) { update(() => { state.tab = tab.dataset.tab; state.room = null; resetRoomUi(); }); scrollTo(0, 0); return; }
  const el = e.target.closest("[data-act]");
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el, e);
});

$("#fileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try { const n = await importBackup(file); render(); toast(`${n} Prüfungen wiederhergestellt`); }
  catch (err) { state.loadError = "Wiederherstellen fehlgeschlagen: " + err.message; render(); }
});

/* ---------- Start ---------- */

useCachedDevices();
loadChecks();
render();
loadDeviceList().then(render);

navigator.storage?.persist?.().catch(() => {});
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

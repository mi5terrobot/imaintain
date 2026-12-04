// Excel: Geräteliste aus dem Repo laden, Sicherung speichern und wiederherstellen

import { store, isoLocal, todayStamp, shareFile } from "./util.js";
import { state, parseDevices, parseChecks, checkToRow, CHECK_COLUMNS, mergeChecks } from "./model.js";

const DEVICE_FILE = "ipads.xlsx";

function lib() {
  if (!window.XLSX) throw new Error("Die Excel-Bibliothek ist nicht geladen. Bitte einmal mit Internet öffnen.");
  return window.XLSX;
}

function sheetRows(wb, name) {
  const sheet = wb.SheetNames.find((n) => n.toLowerCase() === name);
  if (!sheet) return null;
  return lib().utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: "", raw: true })
    .filter((r) => r.some((v) => v !== "" && v != null));
}

/** Zuletzt geladene Liste vom Gerät verwenden (für Offline-Start). */
export function useCachedDevices() {
  state.devices = parseDevices(store.get("repoRaw", []));
}

/** ipads.xlsx aus dem Repo laden. Bei Fehlern bleibt die zuletzt geladene Liste aktiv. */
export async function loadDeviceList() {
  try {
    const res = await fetch(`${DEVICE_FILE}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status === 404 ? `„${DEVICE_FILE}“ liegt nicht im Repo.` : `Server meldet ${res.status}.`);
    const wb = lib().read(await res.arrayBuffer(), { type: "array" });
    const rows = sheetRows(wb, "ipads");
    const devices = parseDevices(rows);
    if (!devices.length) throw new Error("Im Blatt „iPads“ stehen keine aktiven iPads.");
    store.set("repoRaw", rows);
    store.set("repoLoaded", isoLocal());
    state.devices = devices;
    state.loadError = "";
    return true;
  } catch (e) {
    state.loadError = state.devices.length
      ? `Geräteliste konnte nicht aktualisiert werden (${e.message}). Die zuletzt geladene Liste wird verwendet.`
      : `Geräteliste konnte nicht geladen werden: ${e.message}`;
    return false;
  }
}

/** Sicherung: Blatt "Pruefungen" (alle Prüfungen) und "iPads" (aktuelle Liste). */
export async function exportBackup() {
  const X = lib(), wb = X.utils.book_new();
  const rows = [...state.checks].sort((a, b) => a.t - b.t).map(checkToRow);
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CHECK_COLUMNS, ...rows]), "Pruefungen");
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(store.get("repoRaw", [[]])), "iPads");
  const blob = new Blob([X.write(wb, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const done = await shareFile(blob, `iPad-Wartung_Sicherung_${todayStamp()}.xlsx`);
  if (done) store.set("lastBackup", isoLocal());
  return done;
}

/** Sicherung einlesen: fehlende Prüfungen werden ergänzt. Gibt die Anzahl zurück. */
export async function importBackup(file) {
  const wb = lib().read(await file.arrayBuffer(), { type: "array" });
  const rows = sheetRows(wb, "pruefungen");
  if (!rows) throw new Error("Die Datei enthält kein Blatt „Pruefungen“. Bitte eine Sicherung aus der App wählen.");
  return mergeChecks(parseChecks(rows));
}

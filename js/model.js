// Daten und Regeln: Geräte, Prüfungen, Status, Durchgänge

import { store, uid, isoLocal, parseTime, daysAgo } from "./util.js";

export const OVERDUE_DAYS = 30;

/** Gesamter App-Zustand. Nur hier ändern, danach render() aufrufen. */
export const state = {
  devices: [],      // aktive iPads aus ipads.xlsx
  checks: [],       // alle Prüfungen auf diesem Gerät
  person: null,     // gewähltes Profil (Kürzel)
  tab: "rooms",
  room: null,       // geöffneter Raum
  showAll: false,   // alle Räume statt nur eigene
  issuesMine: true,
  loadError: "",
  ui: {},           // flüchtiger Zustand für Dialoge (Auswahl, Bestätigungen, Formular)
};

/* ---------- Geräteliste ---------- */

/** Zeilen aus dem Blatt "iPads" (erste Zeile = Überschriften) → Geräte. */
export function parseDevices(rows) {
  if (!rows?.length) return [];
  const head = rows[0].map((h) => String(h).trim().toLowerCase());
  const col = (r, name) => { const i = head.indexOf(name); return i < 0 ? "" : String(r[i] ?? "").trim(); };
  return rows.slice(1)
    .map((r) => ({
      nr: Number(col(r, "ipad_nr")),
      room: col(r, "raum") || col(r, "standort"),
      pruefer: col(r, "pruefer").toUpperCase(),
      status: (col(r, "status") || "aktiv").toLowerCase(),
      anschluss: col(r, "anschluss"),
      bemerkung: col(r, "bemerkung"),
    }))
    .filter((d) => d.nr && d.status === "aktiv");
}

export const checkable = () => state.devices.filter((d) => d.pruefer);
export const deviceByNr = (nr) => state.devices.find((d) => d.nr === nr);

/** Profile = alle Kürzel aus der Spalte "pruefer", mit Anzahl iPads. */
export function profiles() {
  const p = {};
  for (const d of checkable()) p[d.pruefer] = (p[d.pruefer] || 0) + 1;
  return p;
}

/** Geräte nach Raum gruppiert, in der Reihenfolge der Liste. */
export function groupByRoom(list) {
  const map = new Map();
  for (const d of list) {
    if (!map.has(d.room)) map.set(d.room, []);
    map.get(d.room).push(d);
  }
  return [...map].map(([name, devices]) => ({ name, devices }));
}
export const roomByName = (name) => groupByRoom(checkable()).find((r) => r.name === name);

/* ---------- Prüfungen ---------- */
// Gespeichertes Format (Schlüssel "localChecks") bleibt kompatibel zu früheren Versionen.

export const CHECK_COLUMNS = ["id", "zeitpunkt", "person", "ipad_nr", "standort", "vorhanden", "kabel_defekt", "buchse_defekt", "geraet_defekt", "bemerkung", "typ", "durchgang"];
const yn = (b) => (b ? "ja" : "nein");
const isYes = (v) => ["ja", "true", "1", "x"].includes(String(v ?? "").trim().toLowerCase());

export function checkToRow(c) {
  return [c.id, c.ts, c.person, c.nr, c.standort, yn(c.vorhanden), yn(c.kabel), yn(c.buchse), yn(c.geraet), c.bem || "", c.typ, c.dg || ""];
}

export function parseChecks(rows) {
  if (!rows?.length) return [];
  const head = rows[0].map((h) => String(h).trim().toLowerCase());
  const col = (r, name) => { const i = head.indexOf(name); return i < 0 ? "" : r[i]; };
  return rows.slice(1).map((r) => {
    const t = parseTime(col(r, "zeitpunkt"));
    return {
      id: String(col(r, "id") || ""), ts: t ? isoLocal(t) : "", t,
      person: String(col(r, "person") || ""), nr: Number(col(r, "ipad_nr")), standort: String(col(r, "standort") || ""),
      vorhanden: String(col(r, "vorhanden")).toLowerCase() !== "nein",
      kabel: isYes(col(r, "kabel_defekt")), buchse: isYes(col(r, "buchse_defekt")), geraet: isYes(col(r, "geraet_defekt")),
      bem: String(col(r, "bemerkung") || ""), typ: String(col(r, "typ") || "pruefung").toLowerCase(), dg: String(col(r, "durchgang") || ""),
    };
  }).filter((c) => c.id && c.nr && c.t);
}

const withTime = (c) => ({ ...c, t: parseTime(c.ts) });
const withoutTime = ({ t, ...rest }) => rest;

export function loadChecks() {
  const saved = store.get("localChecks", []);
  const queued = store.get("queue", []); // Reste aus Version 1.x
  state.checks = [...saved, ...queued].map(withTime);
  if (queued.length) { store.set("queue", null); saveChecks(); }
  reindex();
}
export function saveChecks() { store.set("localChecks", state.checks.map(withoutTime)); }

/** Prüfungen aus einer Sicherung ergänzen; gibt die Anzahl neuer Einträge zurück. */
export function mergeChecks(list) {
  const have = new Set(state.checks.map((c) => c.id));
  const fresh = list.filter((c) => !have.has(c.id));
  state.checks.push(...fresh);
  saveChecks(); reindex();
  return fresh.length;
}
export function clearChecks() {
  state.checks = []; saveChecks(); store.set("dg", null); store.set("lastBackup", null); reindex();
}

/* ---------- Index: letzter Stand je iPad ---------- */

let idx = { latest: {}, lastCheck: {}, history: {} };
export function reindex() {
  idx = { latest: {}, lastCheck: {}, history: {} };
  for (const c of [...state.checks].sort((a, b) => a.t - b.t)) {
    idx.latest[c.nr] = c;
    if (c.typ === "pruefung") idx.lastCheck[c.nr] = c;
    (idx.history[c.nr] ||= []).push(c);
  }
}
export const latestCheck = (nr) => idx.latest[nr];
export const history = (nr) => idx.history[nr] || [];

/* ---------- Status ---------- */

export const STATUS_LABEL = { ok: "OK", mangel: "Mangel", defekt: "Defekt", fehlt: "Fehlt", none: "Nie geprüft" };

export function statusOfCheck(c) {
  if (!c) return "none";
  if (c.typ === "behoben") return "ok";
  if (!c.vorhanden) return "fehlt";
  if (c.geraet) return "defekt";
  if (c.kabel || c.buchse) return "mangel";
  return "ok";
}
export const statusOf = (nr) => statusOfCheck(idx.latest[nr]);
export const hasOpenIssue = (nr) => !["ok", "none"].includes(statusOf(nr));

export function issuesOf(c) {
  if (!c || c.typ === "behoben") return [];
  if (!c.vorhanden) return ["Fehlt"];
  return [c.geraet && "Gerät defekt", c.kabel && "Ladekabel defekt", c.buchse && "Ladebuchse defekt"].filter(Boolean);
}

export function countStatus(devices) {
  const c = { ok: 0, mangel: 0, defekt: 0, fehlt: 0, none: 0 };
  for (const d of devices) c[statusOf(d.nr)]++;
  return c;
}

/** Zusammenfassung eines Raums: Zählung, zuletzt geprüft, überfällig, Fortschritt im Durchgang. */
export function roomInfo(room) {
  const run = currentRun();
  let oldest = null, newest = null, never = false, doneInRun = 0;
  for (const d of room.devices) {
    const lc = idx.lastCheck[d.nr];
    if (!lc) never = true;
    else {
      if (!oldest || lc.t < oldest) oldest = lc.t;
      if (!newest || lc.t > newest) newest = lc.t;
    }
    if (run && checkInRun(d.nr, run)) doneInRun++;
  }
  return { counts: countStatus(room.devices), newest, overdue: never || daysAgo(oldest) > OVERDUE_DAYS, doneInRun };
}

/* ---------- Durchgang ("Wartung läuft") ---------- */

export function currentRun() {
  const run = store.get("dg");
  return run && run.person === state.person ? run : null;
}
export function checkInRun(nr, run) {
  const h = idx.history[nr] || [];
  for (let i = h.length - 1; i >= 0; i--) if (h[i].dg === run.id && h[i].typ === "pruefung") return h[i];
  return null;
}
export function endRun() { store.set("dg", null); }

/**
 * Prüfungen speichern. entries: [{ nr, vorhanden, kabel, buchse, geraet, bem }]
 * Startet bei Bedarf einen neuen Durchgang.
 */
export function addChecks(entries) {
  let run = currentRun();
  if (!run) { run = { id: "d" + Date.now().toString(36), person: state.person, start: isoLocal() }; store.set("dg", run); }
  const ts = isoLocal();
  for (const e of entries) {
    const d = deviceByNr(e.nr);
    state.checks.push(withTime({
      id: uid(), ts, person: state.person, nr: e.nr, standort: d?.room || "",
      vorhanden: e.vorhanden !== false, kabel: !!e.kabel, buchse: !!e.buchse, geraet: !!e.geraet, bem: e.bem || "",
      typ: "pruefung", dg: run.id,
    }));
  }
  saveChecks(); reindex();
}

/** Mangel als behoben markieren (setzt das iPad wieder auf OK). */
export function markFixed(nr) {
  const d = deviceByNr(nr);
  state.checks.push(withTime({ id: uid(), ts: isoLocal(), person: state.person, nr, standort: d?.room || "", vorhanden: true, kabel: false, buchse: false, geraet: false, bem: "", typ: "behoben", dg: "" }));
  saveChecks(); reindex();
}

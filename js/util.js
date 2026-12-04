// Kleine Helfer: Speicher, Datum, HTML, Dateien

const PREFIX = "ipw.";

/** Dauerhafter Speicher auf dem Gerät (localStorage). Fehler werden still ignoriert. */
export const store = {
  get(key, fallback = null) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(PREFIX + key);
      else localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch { /* Speicher voll oder gesperrt */ }
  },
};

export const $ = (sel) => document.querySelector(sel);

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export const pad = (n) => String(n).padStart(2, "0");
export const uid = () => "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Lokale Zeit als "2026-12-04T10:15:00" (ohne Zeitzone). */
export function isoLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Liest Zeitangaben aus der App, aus Excel (Seriennummer) oder als "TT.MM.JJJJ". */
export function parseTime(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const u = new Date(Math.round((v - 25569) * 86400000));
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
  }
  const s = String(v).trim().replace(" ", "T");
  let m = s.match(/^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = s.match(/^(\d\d?)\.(\d\d?)\.(\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

export const fmtDate = (d) => (d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : "–");
export const fmtDateTime = (d) => (d ? `${fmtDate(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : "–");
export const daysAgo = (d) => (d ? Math.floor((Date.now() - d.getTime()) / 86400000) : Infinity);
export const todayStamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export function toast(text) {
  const host = $("#toast");
  host.innerHTML = `<div class="msg" role="status">${esc(text)}</div>`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (host.innerHTML = ""), 2200);
}

/** Datei übergeben: am iPhone über das Teilen-Menü, sonst als Download. Gibt false zurück, wenn abgebrochen. */
export async function shareFile(blob, name) {
  let file = null;
  try { file = new File([blob], name, { type: blob.type }); } catch { /* alter Browser */ }
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e?.name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export function isStandalone() {
  return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}
export function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

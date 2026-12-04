// Ansichten: jede Funktion liefert HTML für einen Bildschirm oder ein Overlay

import { esc, store, parseTime, fmtDate, fmtDateTime, daysAgo, isStandalone, isIOS } from "./util.js";
import {
  state, OVERDUE_DAYS, STATUS_LABEL, profiles, checkable, groupByRoom, roomByName, deviceByNr,
  statusOf, statusOfCheck, hasOpenIssue, latestCheck, history, issuesOf, countStatus, roomInfo, currentRun, checkInRun,
} from "./model.js";

const CHECK_ICON = '<svg class="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const COUNT_KEYS = [["ok", "OK"], ["mangel", "Mangel"], ["defekt", "Defekt"], ["fehlt", "Fehlt"], ["none", "Nie geprüft"]];

const countsHtml = (c) =>
  `<div class="counts">${COUNT_KEYS.filter(([k]) => c[k] || k === "ok").map(([k, l]) => `<span><i class="dot d-${k}"></i>${c[k]} ${l}</span>`).join("")}</div>`;
const tileText = (nr) => esc(issuesOf(latestCheck(nr)).join(", ") || STATUS_LABEL[statusOf(nr)]);
const errorBanner = () => (state.loadError ? `<div class="banner err">${esc(state.loadError)}</div>` : "");

/** Status-Schalter für Einzelprüfung und Mehrfachauswahl. act = data-act der Schalter. */
function statusToggles(f, act, anschluss) {
  const off = f.fehlt ? " disabled" : "";
  return `<div class="toggles">
    <button class="tg" data-act="${act}" data-k="fehlt" aria-pressed="${f.fehlt}">Fehlt<small>iPad nicht da</small></button>
    <button class="tg" data-act="${act}" data-k="geraet" aria-pressed="${f.geraet}"${off}>Gerät defekt<small>startet nicht, Display …</small></button>
    <button class="tg warn" data-act="${act}" data-k="kabel" aria-pressed="${f.kabel}"${off}>Ladekabel defekt<small>${esc(anschluss || "Kabel/Netzteil")}</small></button>
    <button class="tg warn" data-act="${act}" data-k="buchse" aria-pressed="${f.buchse}"${off}>Ladebuchse defekt<small>lädt nicht, Wackelkontakt</small></button>
  </div>`;
}
export const anyIssue = (f) => f.fehlt || f.kabel || f.buchse || f.geraet;

function reminders() {
  let h = "";
  if (isIOS() && !isStandalone())
    h += `<div class="banner err"><b>Bitte zum Home-Bildschirm hinzufügen.</b> Im Safari-Tab löscht das iPhone die Daten, wenn die Seite 7 Tage nicht geöffnet wird. Teilen → „Zum Home-Bildschirm“.</div>`;
  const last = parseTime(store.get("lastBackup"));
  if (state.checks.length && daysAgo(last) > 14)
    h += `<div class="banner">Letzte Sicherung: ${last ? fmtDate(last) : "noch keine"}. <button class="btn small" data-act="backup">Jetzt sichern</button></div>`;
  return h;
}

/* ---------- Profilauswahl ---------- */

export function viewProfiles() {
  const p = profiles(), keys = Object.keys(p).sort();
  if (!keys.length)
    return `<div class="stack">${errorBanner()}<div class="empty">${state.devices.length ? "In der Spalte „pruefer“ ist niemand eingetragen." : "Geräteliste wird geladen …"}</div>
      <button class="btn" data-act="reload">Erneut laden</button></div>`;
  return `<div class="stack"><h2>Wer prüft?</h2>${errorBanner()}
    <div class="profiles">${keys.map((k) => {
      const rooms = groupByRoom(checkable().filter((d) => d.pruefer === k)).length;
      return `<button class="card" data-act="pickProfile" data-p="${esc(k)}"><span class="big">${esc(k)}</span><span class="meta">${p[k]} iPads · ${rooms} ${rooms === 1 ? "Raum" : "Räume"}</span></button>`;
    }).join("")}</div></div>`;
}

/* ---------- Räume ---------- */

export function viewRooms() {
  const run = currentRun();
  const mine = checkable().filter((d) => d.pruefer === state.person);
  const rooms = groupByRoom(state.showAll ? checkable() : mine);
  const h = [errorBanner(), reminders()];

  if (run) {
    const done = mine.filter((d) => checkInRun(d.nr, run)).length;
    const pct = mine.length ? Math.round((done / mine.length) * 100) : 0;
    h.push(`<div class="panel"><div><span class="label">Wartung läuft seit ${fmtDate(parseTime(run.start))}</span><br><b>${done} von ${mine.length} deiner iPads geprüft</b></div>
      <div class="bar"><i style="width:${pct}%"></i></div><button class="btn primary" data-act="openReport">Wartung abschließen &amp; Bericht</button></div>`);
  }
  h.push(`<div class="seg" role="group"><button data-act="showMine" aria-pressed="${!state.showAll}">Meine Räume</button><button data-act="showAll" aria-pressed="${state.showAll}">Alle Räume</button></div>`);
  if (!rooms.length) h.push('<div class="empty">Keine Räume zugeordnet.</div>');

  for (const r of rooms) {
    const i = roomInfo(r);
    const badge = i.overdue ? '<span class="badge over">Überfällig</span>' : run && i.doneInRun === r.devices.length ? '<span class="badge done">Erledigt</span>' : "";
    const progress = run && i.doneInRun
      ? `<div class="bar"><i style="width:${Math.round((i.doneInRun / r.devices.length) * 100)}%"></i></div><p class="meta">${i.doneInRun}/${r.devices.length} in diesem Durchgang</p>` : "";
    h.push(`<button class="card" data-act="openRoom" data-room="${esc(r.name)}">
      <div class="card-head"><h3>${esc(r.name)}</h3>${badge}</div>
      <p class="meta">${r.devices.length} iPads${state.showAll ? " · " + esc(r.devices[0].pruefer) : ""} · zuletzt geprüft: ${i.newest ? fmtDate(i.newest) : "nie"}</p>
      ${countsHtml(i.counts)}${progress}</button>`);
  }
  return `<div class="stack">${h.join("")}</div>`;
}

/* ---------- Ein Raum ---------- */

export function viewRoom() {
  const room = roomByName(state.room);
  if (!room) { state.room = null; return viewRooms(); }
  const run = currentRun(), ui = state.ui, info = roomInfo(room);
  const isDone = (d) => run && checkInRun(d.nr, run);
  const open = room.devices.filter((d) => !isDone(d));
  const openOk = open.filter((d) => !hasOpenIssue(d.nr));

  const h = [
    '<button class="back" data-act="closeRoom">‹ Räume</button>',
    `<div><h2>${esc(room.name)}</h2><p class="meta">${room.devices.length} iPads · ${esc(room.devices[0].pruefer)} · zuletzt geprüft: ${info.newest ? fmtDate(info.newest) : "nie"}</p></div>`,
    countsHtml(info.counts),
  ];

  // Mehrfachauswahl
  if (ui.select) {
    const n = Object.keys(ui.select.picked).length, f = ui.select.status;
    const allOpenPicked = open.length > 0 && open.every((d) => ui.select.picked[d.nr]);
    h.push(`<div class="row" style="justify-content:space-between"><p class="hint"><b>Auswahl:</b> iPads antippen, Status wählen, speichern.</p>
      <button class="link" data-act="selectAllOpen">${allOpenPicked ? "Auswahl aufheben" : "Alle offenen auswählen"}</button></div>`);
    h.push(`<div class="grid">${room.devices.map((d) => {
      const on = !!ui.select.picked[d.nr];
      return `<button class="tile t-${statusOf(d.nr)}${on ? " sel" : ""}" data-act="togglePick" data-nr="${d.nr}" aria-pressed="${on}"><span class="pick"></span><span class="n">${d.nr}</span><span class="s">${tileText(d.nr)}</span></button>`;
    }).join("")}</div>`);
    h.push(`<div class="selbar-space"></div><div class="selbar"><div class="wrap">
      <b>${n} ${n === 1 ? "iPad" : "iPads"} ausgewählt – Status:</b>${statusToggles(f, "selectToggle")}
      <div class="row"><button class="btn ${anyIssue(f) ? "danger" : "ok"}" data-act="selectSave"${n ? "" : " disabled"}>${anyIssue(f) ? `Für ${n} speichern` : `Alle ${n} als OK speichern`}</button>
      <button class="btn" data-act="selectCancel">Abbrechen</button></div></div></div>`);
    return `<div class="stack">${h.join("")}</div>`;
  }

  h.push('<button class="btn" data-act="selectStart">Mehrere auswählen</button>');
  if (open.length) {
    h.push(ui.confirmAllOk
      ? `<div class="panel"><b>${openOk.length} iPads als OK speichern?</b><div class="row"><button class="btn ok" data-act="allOkYes">Ja, alle OK</button><button class="btn" data-act="allOkNo">Abbrechen</button></div></div>`
      : `<button class="btn ok" data-act="allOk"${openOk.length ? "" : " disabled"}>Alle restlichen OK (${openOk.length})</button>`);
    const bad = open.length - openOk.length;
    if (bad) h.push(`<p class="hint">${bad} ${bad === 1 ? "iPad hat einen offenen Mangel und wird" : "iPads haben einen offenen Mangel und werden"} nicht automatisch auf OK gesetzt.</p>`);
  } else {
    h.push('<div class="banner"><b>Raum erledigt.</b> Alle iPads sind in diesem Durchgang geprüft.</div>');
  }
  h.push('<p class="hint">iPad antippen, Mängel markieren, speichern. Haken = in diesem Durchgang geprüft.</p>');
  h.push(`<div class="grid">${room.devices.map((d) => {
    const done = isDone(d), st = statusOf(d.nr);
    return `<button class="tile t-${st}${done ? " done" : ""}" data-act="openDevice" data-nr="${d.nr}">${done ? CHECK_ICON : ""}<span class="n">${d.nr}</span><span class="s">${done || st !== "none" ? tileText(d.nr) : "offen"}</span></button>`;
  }).join("")}</div>`);
  return `<div class="stack">${h.join("")}</div>`;
}

/* ---------- Mängel ---------- */

export function viewIssues() {
  const base = state.issuesMine ? checkable().filter((d) => d.pruefer === state.person) : checkable();
  const list = base.filter((d) => hasOpenIssue(d.nr));
  const h = ['<h2>Offene Mängel</h2>',
    `<div class="seg" role="group"><button data-act="issuesMine" aria-pressed="${state.issuesMine}">Meine</button><button data-act="issuesAll" aria-pressed="${!state.issuesMine}">Alle</button></div>`];
  if (!list.length) h.push('<div class="empty">Keine offenen Mängel.</div>');
  else {
    h.push(`<div class="list">${list.map((d) => {
      const c = latestCheck(d.nr);
      return `<div class="li"><span class="dot d-${statusOf(d.nr)}"></span><span class="nr">${d.nr}</span>
        <div class="grow"><b>${esc(issuesOf(c).join(", "))}</b><p class="meta">${esc(d.room)} · ${fmtDate(c.t)} · ${esc(c.person)}${c.bem ? `<br>„${esc(c.bem)}“` : ""}</p></div>
        <button class="btn small" data-act="markFixed" data-nr="${d.nr}">Behoben</button></div>`;
    }).join("")}</div>`);
    h.push('<p class="hint">„Behoben“ setzt das iPad wieder auf OK und wird im Verlauf gespeichert.</p>');
  }
  return `<div class="stack">${h.join("")}</div>`;
}

/* ---------- Übersicht ---------- */

export function viewOverview() {
  const all = checkable(), tot = countStatus(all);
  const stats = [["ok", "OK"], ["mangel", "Mängel"], ["defekt", "Defekt"], ["fehlt", "Fehlen"], ["none", "Nie geprüft"]]
    .map(([k, l]) => `<div class="stat"><div class="v">${tot[k]}</div><div class="k"><i class="dot d-${k}"></i>${l}</div></div>`).join("");
  const rows = groupByRoom(all).map((r) => {
    const i = roomInfo(r), p = i.counts.mangel + i.counts.defekt + i.counts.fehlt;
    return `<tr><td>${esc(r.name)}</td><td>${esc(r.devices[0].pruefer)}</td><td class="num">${r.devices.length}</td>
      <td class="num">${p ? `<b style="color:var(--bad)">${p}</b>` : "0"}</td><td>${i.newest ? fmtDate(i.newest) : "nie"}${i.overdue ? ' <span class="badge over">Überfällig</span>' : ""}</td></tr>`;
  }).join("");
  return `<div class="stack"><h2>Übersicht</h2>${errorBanner()}<div class="stats">${stats}</div>
    <p class="hint">${all.length} iPads in der Wartung. Überfällig: mindestens ein iPad im Raum länger als ${OVERDUE_DAYS} Tage nicht geprüft.</p>
    <div class="table"><table><thead><tr><th>Raum</th><th>Prüfer</th><th class="num">iPads</th><th class="num">Probleme</th><th>Zuletzt</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

/* ---------- Einstellungen ---------- */

export function viewSettings(version) {
  const lastBackup = parseTime(store.get("lastBackup")), loaded = parseTime(store.get("repoLoaded"));
  return `<div class="stack"><h2>Einstellungen</h2>
    <div class="card"><b>Profil: ${esc(state.person)}</b><button class="btn" data-act="profiles">Profil wechseln</button></div>
    ${errorBanner()}
    <div class="label">Geräteliste (ipads.xlsx im Repo)</div>
    <div class="card"><b>${state.devices.length} aktive iPads</b><p class="meta">Zuletzt geladen: ${loaded ? fmtDateTime(loaded) : "–"}</p>
      <button class="btn" data-act="reload">Neu laden</button>
      <p class="hint">Wird bei jedem Start neu geladen. Nach einem Upload auf GitHub kann es bis zu 10 Minuten dauern.</p></div>
    <div class="label">Prüfungen auf diesem Gerät</div>
    <div class="card"><b>${state.checks.length} Prüfungen gespeichert</b><p class="meta">Letzte Sicherung: ${lastBackup ? fmtDateTime(lastBackup) : "noch keine"}</p>
      <button class="btn primary" data-act="backup">Sicherung als Excel speichern</button>
      <button class="btn" data-act="restore">Sicherung wiederherstellen</button>
      <p class="hint">Die Prüfungen liegen nur auf diesem Gerät. Beim Wiederherstellen werden fehlende ergänzt, nichts wird doppelt.</p></div>
    ${state.ui.confirmWipe
      ? '<div class="panel"><b>Wirklich alle Prüfungen auf diesem Gerät löschen?</b><p class="hint">Vorher eine Sicherung speichern.</p><div class="row"><button class="btn danger" data-act="wipeYes">Löschen</button><button class="btn" data-act="wipeNo">Abbrechen</button></div></div>'
      : '<button class="btn" data-act="wipe">Alle Prüfungen löschen</button>'}
    <p class="hint">Version ${version}. Gespeichert werden nur Gerätenummern, Prüfergebnisse und Kürzel.</p></div>`;
}

/* ---------- Overlay: ein iPad prüfen ---------- */

export function deviceSheet(nr) {
  const d = deviceByNr(nr);
  if (!d) return "";
  const run = currentRun(), done = run && checkInRun(nr, run), prev = latestCheck(nr);
  const source = done || (prev && statusOfCheck(prev) !== "ok" ? prev : null);
  const f = (state.ui.form ||= {
    fehlt: source ? !source.vorhanden : false, kabel: !!source?.kabel, buchse: !!source?.buchse, geraet: !!source?.geraet, bem: done?.bem || "",
  });
  const note = done ? `In diesem Durchgang schon geprüft (${fmtDateTime(done.t)}). Speichern ersetzt das Ergebnis.`
    : source ? `Offener Mangel vom ${fmtDate(source.t)} ist vorausgewählt.` : "";
  const hist = history(nr).slice().reverse().slice(0, 8).map((c) =>
    `<p class="meta"><i class="dot d-${statusOfCheck(c)}"></i> ${fmtDateTime(c.t)} · ${esc(c.person)} · ${c.typ === "behoben" ? "Als behoben markiert" : esc(issuesOf(c).join(", ") || "OK")}${c.bem ? " – " + esc(c.bem) : ""}</p>`).join("");

  return `<div class="scrim" data-act="closeSheet"><div class="sheet" role="dialog" aria-modal="true" aria-label="iPad ${nr} prüfen"><div class="grab"></div>
    <div class="card-head"><div><h2>iPad ${nr}</h2><p class="meta">${esc(d.room)}${d.anschluss ? " · " + esc(d.anschluss) : ""}</p></div><button class="btn small" data-act="closeSheet">Schließen</button></div>
    ${note ? `<p class="hint">${note}</p>` : ""}${d.bemerkung ? `<p class="hint">Hinweis: ${esc(d.bemerkung)}</p>` : ""}
    ${statusToggles(f, "formToggle", d.anschluss)}
    <label class="stack" style="gap:4px"><span class="meta">Bemerkung (optional)</span><textarea id="note" placeholder="z. B. Display gesprungen">${esc(f.bem)}</textarea></label>
    <button class="btn ${anyIssue(f) ? "danger" : "ok"}" data-act="saveDevice">${anyIssue(f) ? "Mangel speichern" : "OK speichern"}</button>
    ${hist ? `<details><summary>Verlauf</summary><div class="stack" style="gap:6px;margin-top:8px">${hist}</div></details>` : ""}
  </div></div>`;
}

/* ---------- Overlay: Bericht ---------- */

export function reportSheet(text) {
  const ui = state.ui;
  return `<div class="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="Bericht"><div class="grab"></div>
    <h2>Bericht</h2><p class="hint">Kopieren und z. B. in Teams einfügen, oder als Textdatei speichern.</p>
    <pre class="report" id="reportText">${esc(text)}</pre>
    <div class="row"><button class="btn primary" data-act="copyReport">Text kopieren</button>${navigator.share ? '<button class="btn" data-act="shareReport">Teilen</button>' : ""}</div>
    <button class="btn" data-act="saveReport">Als Textdatei speichern</button>
    ${ui.confirmEnd
      ? '<div class="panel"><b>Durchgang wirklich beenden?</b><p class="hint">Die Ergebnisse bleiben gespeichert. Die nächste Prüfung startet einen neuen Durchgang.</p><div class="row"><button class="btn primary" data-act="endYes">Beenden</button><button class="btn" data-act="endNo">Abbrechen</button></div></div>'
      : '<div class="row"><button class="btn" data-act="closeReport">Weiter prüfen</button><button class="btn ok" data-act="end">Durchgang beenden</button></div>'}
  </div></div>`;
}

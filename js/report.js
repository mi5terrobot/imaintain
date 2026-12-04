// Bericht nach der Wartung: schlanker Text pro Raum

import { fmtDate, todayStamp, shareFile } from "./util.js";
import { state, checkable, groupByRoom, statusOfCheck, issuesOf } from "./model.js";

function issueText(c) {
  return issuesOf(c).map((x) => (x === "Fehlt" ? "fehlt" : x)).join(", ");
}

/** Text für den laufenden Durchgang (run = { id, person }). */
export function buildReport(run) {
  const checks = state.checks.filter((c) => c.dg === run.id && c.typ === "pruefung").sort((a, b) => a.t - b.t);
  const last = {};
  for (const c of checks) last[c.nr] = c;

  const first = checks[0]?.t || new Date(), end = checks.at(-1)?.t || new Date();
  const lines = [
    "iPad-Wartung",
    "Datum: " + (fmtDate(first) === fmtDate(end) ? fmtDate(first) : `${fmtDate(first)} – ${fmtDate(end)}`),
    "Prüfer: " + run.person,
    "",
  ];

  const rooms = groupByRoom(checkable())
    .map((r) => {
      const done = r.devices.filter((d) => last[d.nr]);
      return { name: r.name, total: r.devices.length, done, problems: done.filter((d) => statusOfCheck(last[d.nr]) !== "ok") };
    })
    .filter((r) => r.done.length);

  if (!rooms.length) return [...lines, "Noch keine iPads geprüft."].join("\n");

  const withProblems = rooms.filter((r) => r.problems.length).map((r) => r.name);
  lines.push(`Geprüfte Räume: ${rooms.map((r) => r.name).join(", ")} – davon mit Problemen: ${withProblems.join(", ") || "keine"}`, "");

  for (const r of rooms) {
    const partial = r.done.length < r.total ? ` (${r.done.length} von ${r.total} geprüft)` : "";
    lines.push(`Raum ${r.name}${partial}: ${r.problems.length ? "alles okay, außer bei:" : "alles okay"}`);
    for (const d of r.problems) {
      const c = last[d.nr];
      lines.push(`– iPad ${d.nr}: ${issueText(c)}${c.bem ? ` (${c.bem})` : ""}`);
    }
  }
  return lines.join("\n");
}

export function saveReportFile(text, person) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return shareFile(blob, `iPad-Wartung_${todayStamp()}_${person}.txt`);
}

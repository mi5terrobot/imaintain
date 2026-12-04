# iPad-Wartung

Web-App für die monatliche Wartung der Schul-iPads. Läuft über GitHub Pages und wird am iPhone als Symbol auf dem Home-Bildschirm genutzt.

## Aufbau

```
index.html            Grundgerüst der Seite
manifest.webmanifest  Name und Symbol für den Home-Bildschirm
sw.js                 Offline-Betrieb (Service Worker)
ipads.xlsx            Geräteliste – hier pflegen
css/app.css           Aussehen
icons/                App-Symbole
js/
  main.js             Start, Darstellung, alle Knöpfe (Aktionen)
  views.js            Bildschirme: Profile, Räume, Raum, Mängel, Übersicht, Einstellungen, Overlays
  model.js            Daten und Regeln: Geräte, Prüfungen, Status, Durchgang
  excel.js            ipads.xlsx laden, Sicherung speichern/wiederherstellen
  report.js           Text-Bericht nach der Wartung
  util.js             Helfer: Speicher, Datum, Dateien
```

## Geräteliste ändern

`ipads.xlsx` am Mac bearbeiten (Blatt „iPads“: `ipad_nr`, `raum`, `pruefer`, `status`, `anschluss`, `bemerkung`) und ins Repo hochladen. Die Profile in der App entstehen aus der Spalte `pruefer`. Nach dem Hochladen kann es bis zu 10 Minuten dauern, bis die App die neue Liste sieht.

## Wo die Prüfungen liegen

Nur auf dem jeweiligen iPhone (Browser-Speicher). Nicht auf GitHub. Darum regelmäßig in der App unter Einstellungen „Sicherung als Excel speichern“.

## Neue Version hochladen

```
git add .
git commit -m "Beschreibung"
git push
```

Wenn Dateien dazukommen oder wegfallen: in `sw.js` die Liste `FILES` anpassen und `CACHE` hochzählen.

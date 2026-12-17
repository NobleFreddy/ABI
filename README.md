# Kompass

Deine persönliche Web-App, um Plan und Leben zu organisieren. Ein zentraler Tagesüberblick, ein gemeinsamer Kalender und eine Aufgabenliste, dazu eigene Bereiche:

- **Abi 2027 (NRW):** Noten, Abi-Schnitt, Simulation, Lernplan, Karteikarten, Quiz und Lern-Timer
- **Abikonzert:** Programm und Ablauf, Proben mit Anwesenheit, Aufgaben-Board, Kasse und Tickets, Material und ein Live-Modus für den Konzertabend
- **Stufe:** Stufenliste mit eigenen Feldern pro Person (z. B. Pulli-Größe, bezahlt, Instrument)
- **Schule:** Stundenplan (auch A/B-Wochen), Hausaufgaben, Klausurplan, Fehlzeiten mit Entschuldigungs-Fristen
- **Ich:** Gewohnheiten mit Serien, Stimmung und Schlaf in 10 Sekunden, Journal mit Tagesfrage, Notizen mit Verlinkungen und eine Ideen-Inbox

> **Du bist Admin, andere sehen nur, was du freigibst.** Mit deinem Konto siehst und bearbeitest du alles, deine Daten werden zwischen deinen Geräten abgeglichen. Mitglieder (z. B. Band, Chor, Orga-Team) melden sich über einen Einladungslink an und sehen nur Programm, Proben, ihre eigenen Aufgaben usw. – je nach Rolle. Abi, Schule, Stufenliste und „Ich“ bleiben immer privat.

**Deine Abiturfächer:**
1. Geographie (LK, schriftlich)
2. Latein (LK, schriftlich)
3. Mathematik (GK, schriftlich, WTR)
4. Biologie (GK, mündlich)

---

## Online nutzen

**https://noblefreddy.github.io/ABI/** – funktioniert auch auf dem Handy (im Browser „Zum Startbildschirm hinzufügen“).

Bei jedem Hochladen auf `main` baut GitHub die Seite automatisch (inkl. Tests) und legt das fertige Ergebnis in den Ordner **`docs/`** auf `main` und zusätzlich in den Branch **`gh-pages`** (`.github/workflows/deploy.yml`).

Einstellung unter **Settings → Pages → Source: „Deploy from a branch“** – jede dieser Varianten funktioniert:
- `main` / `(root)` – die Startseite leitet automatisch nach `docs/` weiter
- `main` / `docs`
- `gh-pages` / `(root)`

> Den Ordner `docs/` nicht von Hand bearbeiten – er wird bei jedem Hochladen neu gebaut. Vor eigenem Hochladen deshalb erst `git pull`.

> Nach dem Anmelden sind deine Daten auf jedem Gerät dieselben (PC, Handy, lokale Version) – sie werden über deine private Cloud abgeglichen. Offline funktioniert alles weiter, Änderungen werden nachgeholt.

## Anmelden, Mitglieder und Freigaben

**Einmalig einrichten (Admin):**
1. Kompass öffnen und unter der Anmeldung auf **„Admin-Konto einrichten“** klicken (oder `#/setup` an die Adresse hängen).
2. Den Code aus der Datei **`KOMPASS-EINRICHTUNG.txt`** im Projektordner eingeben (die Datei wird nie hochgeladen), dazu Name, E-Mail und Passwort.
3. Fertig – der Code ist danach ungültig. Beim ersten Anmelden werden die Daten aus diesem Browser in die Cloud übernommen. Hat ein anderes Gerät andere Daten, fragt Kompass, welcher Stand gelten soll (vorher am besten eine Sicherung herunterladen).

> Hast du im selben Supabase-Projekt schon ein Konto (z. B. für Planspiel Börse), gilt für diese E-Mail das Passwort dieses Kontos.

**Mitglieder einladen:** unter **Mitglieder & Freigaben → Einladungslinks**
- Ein Link legt die **Rolle** fest, wie lange er gilt und wie oft er genutzt werden kann (eine Person oder eine ganze Gruppe).
- Optional verknüpft er das neue Konto direkt mit einer **Person aus der Stufenliste** – dann sieht sie ihre eigenen Aufgaben, Proben und ihre Anwesenheit.
- Wer den Link öffnet, legt sich mit Name, **Benutzername** und Passwort einen Zugang an – ganz ohne E-Mail. Der Benutzername wird aus dem Namen vorgeschlagen (z. B. „anna.mueller“).

**Anmelden:** Mitglieder mit Benutzername und Passwort, du als Admin im selben Feld mit deiner E-Mail.
- **„Angemeldet bleiben“** (Standard): Man bleibt angemeldet, bis man sich abmeldet.
- Ausgeschaltet – gut auf fremden oder geteilten Geräten: Beim Schließen des Browsers ist man abgemeldet.

**Rollen:** Vorlagen sind *Mitwirkende*, *Orga-Team*, *Technik* und *Nur Programm*. Du kannst sie ändern, neue anlegen und einzelnen Mitgliedern zusätzliche Rechte geben.

| Freigabe | Mitglied sieht |
|---|---|
| Programm & Ablauf | Nummern mit Uhrzeiten, Mitwirkenden (Namen) und Technikbedarf |
| Probenplan | Probentermine, kann zu- oder absagen (mit Notiz), eigene Anwesenheit |
| Eigene Aufgaben | die eigenen Konzert-Aufgaben, kann sie abhaken |
| Alle Konzert-Aufgaben | das Aufgaben-Board zum Lesen (wer macht was bis wann) |
| Materialliste | was fehlt, was organisiert ist, wer sich kümmert |

- Zusagen siehst du direkt in der jeweiligen Probe, abgehakte Aufgaben landen automatisch in deiner Aufgabenliste.
- Mit **„Als Mitglied ansehen“** prüfst du jede Rolle vorher.
- Mitglieder sehen nur kleine Auszüge („Freigaben“), nie die ganzen Daten: keine Notizen, keine Kasse, keine Kontaktdaten oder Zusatzfelder aus der Stufenliste, keine Anwesenheit anderer.
- **Passwort vergessen?** Im Mitglied ein neues setzen und direkt weitergeben; ändern kann es jede Person unter „Konto“ selbst.
- **Zugang pausieren oder entfernen** geht jederzeit im Mitglied. Beim Entfernen wird das Konto gelöscht und der Benutzername wieder frei.

## Lokal starten

**Doppelklick auf `ABI-starten.bat`**
- Beim ersten Start werden die nötigen Pakete installiert. Das dauert einmalig etwa eine Minute.
- Danach öffnet sich der Browser mit `http://localhost:5180`.
- Das schwarze Fenster offen lassen, solange du die App nutzt. Zum Beenden das Fenster schließen.

Alternativ im Terminal:

```bash
npm install
```

```bash
npm start
```

> Wichtig: Öffne die App immer über `localhost:5180`. Der Browser speichert die Daten pro Adresse. Unter einer anderen Adresse oder einem anderen Port sähe die App leer aus, obwohl die Daten noch da sind.

---

## Gehen meine Daten verloren, wenn ich die Seite schließe?

**Nein.**
- Jede Änderung wird sofort im Browser gespeichert und ist auch nach dem Schließen von Tab, Browser oder PC wieder da.
- Zusätzlich wird sie kurz danach in deine private Cloud hochgeladen (Supabase, Server in Frankfurt). Lesen kann sie nur dein Admin-Konto. Unten in der Seitenleiste steht, ob alles gesichert ist.
- Beim **Abmelden** auf einem fremden Gerät „Vom Gerät entfernen“ wählen – die Cloud behält alles.
- Die App bittet den Browser außerdem um dauerhaften Speicher, damit er die Daten nicht von selbst aufräumt.

Eine eigene Sicherungsdatei ist trotzdem sinnvoll, etwa vor großen Änderungen. Dafür gibt es unter **Einstellungen & Backup** zwei Wege:

1. **Automatisches Backup in eine Datei** (Chrome/Edge):
   - Wähle einmal eine Datei, am besten in OneDrive oder Dokumente.
   - Ab dann speichert die App jede Änderung zusätzlich dorthin.
   - Nach einem Neustart fragt der Browser eventuell einmal nach Erlaubnis („Backup wieder verbinden“).
2. **Backup herunterladen / wiederherstellen:** Die Datei enthält alle Daten aus allen Bereichen und lässt sich jederzeit wieder einspielen, auch auf einem anderen PC. Backups aus dem alten Abi-Cockpit lassen sich weiterhin einspielen.


---

## Funktionen

### Für alles

| Seite | Was du damit machst |
|---|---|
| **Heute** | Begrüßung mit Kurzlage, Schnellerfassung, was heute ansteht, Stundenplan von heute (oder morgen), die nächsten 7 Tage, Vorschläge „Als Nächstes“ (Überfälliges, Konflikte mit Abiprüfungen, Entschuldigungs-Fristen, Klausuren ohne Lernplan, Serien in Gefahr, freie Zeit für einen Lernblock …), Gewohnheiten abhaken und Stimmung mit einem Klick, Frage des Tages, Kacheln für Abi und Konzert, Wochenrückblick |
| **Kalender** | Alle Bereiche in einem Kalender: Abiprüfungen, eigene Termine, Klausuren, Proben, Konzert, Ferien und fällige Aufgaben. Filter nach Bereich, Warnung bei Terminen an Prüfungstagen, Export als `.ics` fürs Handy |
| **Aufgaben** | Eine Liste für alles, gruppiert nach Überfällig, Heute, Diese Woche, Später. Mit Bereich, Priorität, Unteraufgaben und Notizen |
| **Suche (Strg + K)** | Seiten, Aufgaben, Personen, Programmpunkte, Proben, Abi-Themen und Notizen finden – oder direkt etwas Neues anlegen |

### Schnellerfassung

Im Feld auf „Heute“ oder in der Suche einfach losschreiben:

| Eingabe | Ergebnis |
|---|---|
| `Plakate drucken morgen #konzert !` | Aufgabe im Bereich Abikonzert, fällig morgen, wichtig |
| `Probe Fr 17 Uhr @Aula` | Probe am nächsten Freitag um 17 Uhr in der Aula |
| `Zahnarzt 12.01. 15:30` | Termin mit Datum und Uhrzeit |
| `Vokabeln in 3 Tagen #abi` | Abi-Aufgabe in drei Tagen |
| `HA Mathe S. 45 Nr. 3 nächste Stunde` | Hausaufgabe in Mathe, fällig in der nächsten Mathestunde laut Stundenplan |
| `Klausur Latein 14.01.` | Klausur im Klausurplan (Uhrzeit kommt aus dem Stundenplan, wenn du sie dort einträgst) |
| `Idee: Motto 80er` | Landet in der Ideen-Inbox |

Erkannt werden `heute`, `morgen`, `übermorgen`, Wochentage, `in N Tagen/Wochen`, Daten wie `12.01.`, Uhrzeiten wie `17:30` oder `17 Uhr`, `#abi #konzert #stufe #schule #privat`, `!` für wichtig und `@Ort` (Leerzeichen als `_`). Schulfächer erkennt Kompass am Namen (`Mathe`, `Erdkunde` …) oder am genauen Kürzel aus deinem Stundenplan; `HA`, `Hausaufgabe`, `Klausur` und `Test` schalten auf den Bereich Schule.

### Abikonzert

| Seite | Was du damit machst |
|---|---|
| **Übersicht** | Countdown, Kennzahlen, Hinweise auf Probleme, Kurzablauf, Eckdaten (Datum, Ort, Ticketpreis, Plätze, Budget) |
| **Programm** | Nummern per Drag & Drop sortieren, Dauer und Umbauzeit, automatisch berechnete Startzeiten, Mitwirkende aus der Stufenliste, Technikbedarf, Status, Druckansicht |
| **Proben** | Einzelne oder wöchentliche Proben, Anwesenheit mit einem Klick (da, verspätet, entschuldigt, fehlt), Protokoll. Auswertung mit Quote pro Person und Warnung, wenn bei einer Nummer jemand oft fehlt |
| **Aufgaben** | Board mit Offen, In Arbeit und Erledigt, Kategorien und Verantwortlichen |
| **Kasse & Tickets** | Ticketverkäufe pro Verkäufer:in, offene Beträge, Einnahmen und Ausgaben, Budget |
| **Material** | Was fehlt, ist organisiert oder schon da, wer sich kümmert, was zurückgegeben werden muss |
| **Live-Modus** | Große Anzeige für den Konzertabend: aktuelle und nächste Nummer, Zeit pro Nummer, Verzug zum Zeitplan. Weiter mit → oder Leertaste |

### Schule

| Seite | Was du damit machst |
|---|---|
| **Übersicht** | Stunden von heute (nach Schulschluss: vom nächsten Schultag) mit „jetzt“ und „als Nächstes“, fällige Hausaufgaben, Klausuren, offene Entschuldigungen, Schultage bis zu den nächsten Ferien |
| **Stundenplan** | Wochenraster mit Doppelstunden, A/B-Wochen, Räumen und Lehrkräften. Fächer lassen sich aus deinen Abi-Kursen übernehmen. Stundenzeiten, Ferien und Frist für Entschuldigungen sind einstellbar |
| **Hausaufgaben** | „Zur nächsten Stunde“ rechnet das Datum aus dem Stundenplan aus. Gruppiert nach Überfällig, Heute, Morgen, Diese Woche, Später, mit Filter nach Fach |
| **Klausuren** | Klausurplan mit Countdown; ein Klick legt einen Lernplan an (7, 4 und 1 Tag vorher). Ergebnisse eintragen, Schnitt pro Fach |
| **Fehlzeiten** | Fehltage oder einzelne Stunden eintragen. Kompass zählt die verpassten Stunden pro Fach, zeigt die Frist für die Entschuldigung und schreibt dir einen Entschuldigungstext zum Ausdrucken |

Die NRW-Ferien bis zu den Sommerferien 2027 sind schon eingetragen (Quelle: Ferienordnung des Schulministeriums NRW). **Bewegliche Ferientage legt jede Schule selbst fest** – trag sie unter „Stundenplan → Zeiten & Ferien“ ein.

### Ich

| Seite | Was du damit machst |
|---|---|
| **Gewohnheiten** | Gewohnheiten zum Abhaken oder mit Menge (z. B. 15 min lesen), täglich, an bestimmten Tagen oder x-mal pro Woche. Serien, beste Serie, Quote und Verlauf über ein halbes Jahr. Check-in für Stimmung, Energie und Schlaf in zehn Sekunden, Stimmungskalender und Schlafdiagramm (auch als Tabelle) |
| **Was Kompass bemerkt** | Sucht nach Zusammenhängen, z. B. „An Tagen mit Sport lernst du länger“ oder „nach mehr Schlaf bist du besser drauf“. Erst ab genug Daten, und nur Zusammenhänge – keine Beweise |
| **Journal** | Jeden Tag eine andere Frage, dazu ein Highlight und freier Text. Monatsübersicht mit Stimmung, Rückblick „vor einer Woche / einem Monat / einem Jahr“, Suche |
| **Notizen & Ideen** | Ideen schnell in die Inbox (auch mit Strg + K und `Idee: …`), später zur Aufgabe oder Notiz machen. Notizen mit Überschriften, Listen, Checkboxen, `[[Verlinkungen]]` zu anderen Notizen, `#tags` und „Verlinkt von“ |

### Stufe

Die **Stufenliste** nimmt Namen einzeln oder als ganze Liste auf (ein Name pro Zeile). Pro Person gibt es Tags (Band, Chor, Technik …), Instrument, Kontakt, Notizen und **eigene Felder**, z. B. Auswahl, Häkchen, Zahl oder Datum. Bei jeder Person siehst du ihre Probenquote, ihre Nummern, offene Aufgaben und verkaufte Tickets.

### Abi

| Seite | Was du damit machst |
|---|---|
| **Übersicht** | Countdown zu jeder Prüfung, Abi-Prognose, Lernfortschritt, fällige Karteikarten, Abi-Termine und Abi-Aufgaben |
| **Noten & Kurse** | Halbjahresnoten Q1.1–Q2.2 (0–15 Punkte), Prognosen markieren, Einzelnoten (Klausuren/sonstige Mitarbeit) mit Notenvorschlag, Pflichtkurse markieren |
| **Abi-Rechner** | Offizielle Berechnung nach APO-GOSt NRW: Block I mit automatischer Auswahl der besten 35–40 Kurse, Defizitprüfung, Block II mit mündlicher Zusatzprüfung, Zielrechner, Was-wäre-wenn |
| **Abi-Simulation** | Hochrechnung des ganzen Abis aus den bisherigen Noten. Kommazahlen mit bis zu 3 Nachkommastellen, exakte Werte auf 3 Nachkommastellen, Rundung einstellbar (sicher/abrunden, mathematisch, optimistisch/aufrunden), schlechtester/realistischer/bester Fall |
| **Lernplan & Themen** | Alle Schwerpunkte der Abiturvorgaben 2027, Fokus-Themen markiert, Status und Selbsteinschätzung, automatischer Wochenplan bis zur Prüfung, schwächste Themen, Altklausuren-Tracker |
| **Karteikarten** | Rund 390 vorbereitete Karten plus eigene. Wiederholung mit Spaced Repetition (SM-2), Formeln werden schön dargestellt |
| **Quiz** | Rund 150 Multiple-Choice-Fragen mit Erklärungen, pro Thema oder gemischt, falsche Fragen gezielt wiederholen |
| **Lern-Timer** | Pomodoro und Stoppuhr, Lernzeit pro Fach, Wochenziel, Lernserie, Diagramme und Aktivitäts-Heatmap |

Die offiziellen Abi-Termine 2027 stehen automatisch im Kalender. Frühere Abi-To-dos und -Termine wurden beim ersten Start einmalig in die zentrale Aufgabenliste und den Kalender übernommen.

### Tastenkürzel

**Überall:** Strg + K (Mac: Cmd + K) öffnet Suche und Schnellerfassung.

**Karteikarten:**
- Leertaste: Antwort zeigen
- 1–4: bewerten (Nochmal, Schwer, Gut, Einfach)

**Quiz:**
- 1–4: Antwort wählen
- Enter: nächste Frage

**Live-Modus:** → oder Leertaste: nächste Nummer, ←: zurück

---

## Grundlagen der Berechnung (NRW, Abitur 2027)

**Block I**
- Formel: (P ÷ S) × 40, mathematisch gerundet. LK-Kurse zählen doppelt.
- Umfang: 35–40 Kurse, mindestens 200 Punkte.
- Defizite: höchstens 7 bei 35–37 Kursen, höchstens 8 bei 38–40 Kursen, davon höchstens 3 im LK.
- Kurse mit 0 Punkten gelten als nicht belegt.

**Zulassung**
- Mindestens 38 anrechenbare Kurse belegt: 30 Grundkurse und 8 Leistungskurse.
- Vertiefungskurse sind nicht anrechenbar.

**Block II**
- Jede der 4 Prüfungen zählt fünffach, mindestens 100 Punkte.
- Mit **besonderer Lernleistung** (im Abi-Rechner aktivierbar) zählen alle 4 Prüfungen und die Lernleistung vierfach.
- In 2 Fächern (darunter ein LK) jeweils mindestens 5 Punkte einfach.
- Mit mündlicher Zusatzprüfung zählen schriftlich und mündlich im Verhältnis 2 : 1.

**Note:** 17/3 − Gesamtpunkte/180, auf eine Nachkommastelle abgeschnitten. Ab 823 Punkten gibt es die 1,0, mit 300 Punkten die 4,0.

**Quellen:**
- Merkblatt zur Berechnung der Gesamtqualifikation (MSB NRW, Stand August 2018). Alle vier Rechenbeispiele daraus sind als automatische Tests hinterlegt.
- APO-GOSt
- „Zentralabitur 2027 – Vorgaben“ für Geographie, Latein, Mathematik und Biologie
- Termine nach BASS 13-32 Nr. 6

Die Pflicht-Markierungen bei den Kursen sind ein Vorschlag nach § 28 APO-GOSt. Gleiche sie im Zweifel mit deiner Oberstufenkoordination ab.

Die Lerninhalte sind Basiswissen zum Wiederholen und ersetzen nicht den Unterricht. Karten lassen sich bearbeiten oder ausblenden.

---

## Für Entwickler

```bash
npm test
```

```bash
npm run build
```

- **Technik:** Vite, React, TypeScript, Tailwind CSS 4, Zustand (persist), KaTeX
- **Rechenlogik:** `src/lib/abi-calc.ts`, `src/lib/abi-simulation.ts` (mit Tests)
- **Bereiche:** `src/lib/areas.ts`; zentrale Aufgaben und Termine in `src/store/core.ts`, Stufenliste in `src/store/stufe.ts`, Abikonzert in `src/store/konzert.ts` (Berechnungen in `src/lib/konzert.ts`), Schule in `src/store/schule.ts` (Stundenplan-Logik in `src/lib/schule.ts`), Gewohnheiten, Journal und Notizen in `src/store/leben.ts` (Serien und Zusammenhänge in `src/lib/habits.ts`, Verlinkungen in `src/lib/notes.ts`)
- **Schnellerfassung:** `src/lib/quick.ts` (mit Tests)
- **Lerninhalte:** `src/content/*.cards.ts` (Themenbäume in `src/content/<fach>.ts`)
- **Datenspeicherung und Backup:** je Bereich ein eigener Speicher im Browser; `src/lib/backup.ts` sichert alle zusammen in eine Datei
- **Supabase:** Projekt in Frankfurt, gemeinsam mit einer anderen App genutzt – alle Kompass-Tabellen heißen `kompass_*` und sind per Row Level Security abgeschottet (`supabase/migrations/`). Der Client-Schlüssel in `src/lib/supabase.ts` ist öffentlich gedacht; was erlaubt ist, entscheiden die Regeln in der Datenbank.
  - `kompass_documents`: ein JSON-Dokument je Bereich, nur für den Admin (`src/lib/cloud.ts`, Abgleich-Logik in `src/lib/syncplan.ts` mit Tests)
  - `kompass_shared` / `kompass_shared_personal`: die Freigaben für Mitglieder (`src/lib/share.ts` baut sie, mit Tests; `src/lib/publish.ts` lädt sie hoch)
  - `kompass_responses`: Zu-/Absagen und erledigte Aufgaben der Mitglieder
  - Edge Function `supabase/functions/kompass-auth`: Einladung einlösen, einmalige Einrichtung, Passwort setzen
  - Mitglieder-Ansicht: `src/member/`, Verwaltung: `src/pages/Mitglieder.tsx`

// sketch.js – p5.js: Bild des Verlaufs, fährt beim Abspielen mit
// Raster wie im Selbstexperiment (siehe CLAUDE.md, «Raster»):
//   X-Achse: Tage
//   primäre Y-Achse: 6 Stufen der Symptome
//   sekundäre Y-Achse: Uhrzeit für die Ruhezeiten, Mitternacht in der Mitte
// Stufen- und Uhrzeit-Zahlen sind nur Konstruktionshilfe und werden nie angezeigt.
//
// Schritt 3: Das Bild entsteht beim Abspielen, im Takt des Klangs.
//   Tone.Transport gibt die Zeit vor (window.klang aus sound.js), p5 zeichnet danach.
//   Vor dem ersten Abspielen: nur das Raster. Am Ende bleibt das ganze Bild stehen.
//   Die Bänder enden an der Spitze rund wie sonst auch – keine Kreise.
//   Bewegung aus (Startwert: prefers-reduced-motion): ganzes Bild sofort; welcher Tag
//   gerade klingt, zeigen eine feine senkrechte Linie und die fette Tagesbeschriftung.
//
// Bild fährt mit wie im Film: Sichtbar ist ein Ausschnitt von Tagen; die Spitze der
// Bänder bleibt an einer festen Stelle (spitzePosition), das Bild gleitet stetig nach links.
// Am Ende bleibt es genau so stehen, im gleichen Massstab (kein Herauszoomen).
// Die Übersicht aller Tage gibt es nur bei Bewegung aus (dort fährt nichts mit).

// Stelle der Spitze der Bänder beim Mitfahren, als Anteil der Bildbreite (0 = links, 1 = rechts)
let spitzePosition = 2 / 3;

// Sichtbare Tage beim Mitfahren: auf dem Handy etwa eine Woche, auf grossen Bildschirmen zwei
const SICHTBARE_TAGE = { handy: 7, gross: 14, grenzeBreite: 700 };


// Zeichen (Schritt 4): Medikamente und Ereignisse im Streifen über dem Raster,
// Beschwerden im Streifen darunter. SVGs aus zeichen/, Farben und Formen unverändert.
// Zeichen klingen nicht.
const ZEICHEN = {
  groesseAnteil: 0.6,       // Grösse relativ zur Tagesspalte beim Mitfahren …
  groesseMin: 22,           // … aber nie kleiner (auf dem Handy erkennbar)
  groesseMax: 38,
  uebersichtMin: 14,        // Übersicht (Bewegung aus): kleiner, damit 28 Tage Platz haben
  breiteFaktor: 1.3,        // Box breiter als hoch – lange, flache Formen werden nicht winzig
  versatz: 0.62,            // Abstand der Zeichen eines Tages, relativ zur Grösse (< 1: dicht, überlappend)
  abstand: 8,               // Weissraum zwischen Streifen und Raster bzw. Rand
  beschwerdenVariante: "-2" // Beschwerden gibt es als -1 (fein) und -2 (kräftig)
};

const STUFEN = 6;

const BILD = {
  verhaeltnisQuer: 0.6,     // Höhe = Breite × Verhältnis (Querformat)
  verhaeltnisHoch: 1.25,    // Handy-Hochformat: deutlich höher
  maxHoeheAnteil: 0.72,     // höchstens dieser Anteil der Fensterhöhe
  minHoehe: 300,
  randGross: 32,            // Weissraum links/rechts
  randKlein: 16,            // auf schmalen Bildschirmen
  innenRand: 6,             // Weissraum oben/unten

  rasterGrob: "#BDBDBD",    // Stufengrenzen
  rasterFein: "#DEDEDE",    // Linien dazwischen
  punktAbstand: 8,

  bandAnteil: 0.72,         // Banddicke relativ zur Stufenhöhe
  bandMaxSpalte: 0.68,      // … aber nie dicker als dieser Anteil der Tagesspalte
  plateauAnteil: 0.45,      // waagrechtes Stück pro Tag, relativ zur Tagesspalte

  ruheFarbe: ruheFarbe.farbe,   // aus data.js
  ruheBreiteAnteil: 0.17,   // Säulenbreite relativ zur Tagesspalte
  mitternachtFarbe: "#E3B21F",
  tagLinieFarbe: "#1F1F1F", // Linie durch den klingenden Tag (Bewegung aus), wie die Textfarbe
  tagLinieDicke: 1
};

let leinwand;
let ebenenSpeicher = null;
let bewegung = true;   // Bewegung an/aus, Startwert in setup() nach prefers-reduced-motion

// ---------- Aufbau ----------

// Höhe = Raster (wie bisher) + Zeichen-Streifen oben und unten
function bildMasse() {
  const breite = document.getElementById("leinwand").clientWidth;
  const hochformat = window.innerHeight > window.innerWidth;
  const verhaeltnis = hochformat ? BILD.verhaeltnisHoch : BILD.verhaeltnisQuer;
  const raster = Math.max(BILD.minHoehe, Math.min(breite * verhaeltnis, window.innerHeight * BILD.maxHoeheAnteil));
  const streifen = streifenHoehen(breite);
  return { breite, hoehe: Math.round(raster + streifen.oben + streifen.unten) };
}

function rand(breite = width) {
  return breite < 600 ? BILD.randKlein : BILD.randGross;
}

function setup() {
  const behaelter = document.getElementById("leinwand");
  const m = bildMasse();
  leinwand = createCanvas(m.breite, m.hoehe);
  leinwand.parent(behaelter);
  leinwand.elt.setAttribute("role", "img");
  leinwand.elt.setAttribute("aria-label", beschreibung());
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noLoop();   // gezeichnet wird nur, solange der Klang läuft (siehe klangVerbinden)
  tageAufbauen();
  legendeAufbauen();
  zeichenLaden();
  bewegungEinrichten();
  klangVerbinden();
}

// Bewegung an/aus – Startwert folgt prefers-reduced-motion, lässt sich aber jederzeit
// umschalten (wer «Bewegung reduzieren» eingeschaltet hat, kann den Film trotzdem mitfahren lassen)
function bewegungEinrichten() {
  const schalter = document.getElementById("bewegung");
  const anzeigen = () => {
    schalter.setAttribute("aria-checked", bewegung ? "true" : "false");
    schalter.querySelector(".schalter-zustand").textContent = bewegung ? "an" : "aus";
  };
  bewegung = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  anzeigen();
  schalter.addEventListener("click", () => {
    bewegung = !bewegung;
    anzeigen();
    redraw();
  });
}

// Solange der Klang läuft, jedes Bild neu zeichnen; sonst einmal (Pause, Ende)
function klangVerbinden() {
  if (!window.klang) return;
  window.klang.beobachten(z => {
    if (z.laeuft) loop();
    else { noLoop(); redraw(); }
  });
}

// Wie weit die Wiedergabe ist, in Tagen (0 … Anzahl Tage), nach der Transport-Zeit.
// null = noch nie abgespielt. Gemessen an dem, was gerade zu hören ist
// (ohne Tone.js-Vorlauf, abzüglich der Ausgabe-Verzögerung des Geräts).
function fortschritt() {
  const k = window.klang;
  if (!k) return null;
  const z = k.zustand();
  const tage = beispielwoche.length;
  if (z.fertig) return tage;
  if (!z.gestartet) return null;
  const t = k.transport;
  if (t.state === "stopped") return 0;
  const ctx = Tone.getContext().rawContext;
  const verzoegerung = ctx.outputLatency || ctx.baseLatency || 0;
  const sekunden = t.getSecondsAtTime(Tone.immediate() - verzoegerung);
  return Math.max(0, Math.min(tage, sekunden / k.sekundenProTag));
}

function windowResized() {
  const m = bildMasse();
  resizeCanvas(m.breite, m.hoehe);
  redraw();
}

// ---------- Zeichnen ----------

function draw() {
  blendMode(BLEND);
  background(255);

  const p = fortschritt();
  const tage = beispielwoche.length;
  const f = flaeche(p === null ? 0 : p, !bewegung);
  punktraster(f);
  const klingt = klingenderTag(p);
  beschriftungAusrichten(f, klingt);

  if (bewegung && p === null) {   // vor dem ersten Abspielen: nur das Raster
    mitternachtslinie(f);
    return;
  }
  // Mit Bewegung wächst das Bild bis zur Spitze; ohne Bewegung ist alles sichtbar.
  const bisTag = bewegung ? Math.min(tage - 1, Math.floor(p)) : tage - 1;
  const bisX = bewegung ? f.versatz + p * f.spalte : Infinity;

  ruhezeitenZeichnen(f, bisTag);
  mitternachtslinie(f);
  zeichenZeichnen(f, bisTag);

  // Jedes Symptom zuerst einzeln zeichnen (ohne Selbst-Überlagerung),
  // dann die Symptome untereinander und mit den Ruhezeiten mit MULTIPLY überlagern.
  for (const s of symptome) {
    const ebene = symptomEbene();
    ebene.clear();
    symptomZeichnen(ebene, s, f, bisX);
    blendMode(MULTIPLY);
    image(ebene, 0, 0, width, height);
    blendMode(BLEND);
  }

  if (klingt !== null) tagLinie(f, klingt);
}

// Bewegung aus: Welcher Tag gerade klingt (auch in der Pause); null = keiner
// (mit Bewegung zeigt das die Spitze der Bänder; vor dem Abspielen und am Ende klingt nichts)
function klingenderTag(p) {
  if (bewegung || p === null) return null;
  const k = window.klang;
  if (!k || k.zustand().fertig) return null;
  return Math.min(beispielwoche.length - 1, Math.floor(p));
}

// Feine senkrechte Linie in Textfarbe durch den klingenden Tag
function tagLinie(f, i) {
  stroke(BILD.tagLinieFarbe);
  strokeWeight(BILD.tagLinieDicke);
  strokeCap(SQUARE);
  const x = Math.round(tagX(i, f)) + 0.5;
  line(x, 0, x, height);   // durch Raster und beide Zeichen-Streifen
}

// ---------- Zeichen (nur Bild) ----------

// Name → Datei: «Sehstörung» → zeichen/sehstoerung-2.svg, «Kortison» → zeichen/kortison.svg
function zeichenDatei(kategorie, name) {
  const basis = name.toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/\s+/g, "-");
  const variante = kategorie === "beschwerden" ? ZEICHEN.beschwerdenVariante : "";
  return `zeichen/${basis}${variante}.svg`;
}

const zeichenBilder = {};   // Datei → Image (lädt einmal, zeichnet neu, sobald geladen)

function zeichenBild(kategorie, name) {
  const datei = zeichenDatei(kategorie, name);
  if (!zeichenBilder[datei]) {
    const img = new Image();
    img.onload = () => redraw();
    img.onerror = () => console.warn(`Zeichen fehlt: ${datei}`);
    img.src = datei;
    zeichenBilder[datei] = img;
  }
  return zeichenBilder[datei];
}

function zeichenLaden() {
  for (const t of beispielwoche) {
    for (const [kategorie, name] of zeichenAm(t).alle) zeichenBild(kategorie, name);
  }
}

// Zeichen eines Tages: oben Medikamente, dann Ereignisse; unten Beschwerden
function zeichenAm(t) {
  const oben = [
    ...(t.medikamente || []).map(n => ["medikamente", n]),
    ...(t.ereignisse || []).map(n => ["ereignisse", n])
  ];
  const unten = (t.beschwerden || []).map(n => ["beschwerden", n]);
  return { oben, unten, alle: [...oben, ...unten] };
}

// Grösse beim Mitfahren – bestimmt auch die Höhe der Streifen
function zeichenGrundgroesse(breite = width) {
  const spalte = (breite - 2 * rand(breite)) / sichtbareTage(breite);
  return Math.max(ZEICHEN.groesseMin, Math.min(ZEICHEN.groesseMax, spalte * ZEICHEN.groesseAnteil));
}

function zeichenGroesse(f) {
  const grund = zeichenGrundgroesse();
  if (!f.uebersicht) return grund;
  return Math.max(ZEICHEN.uebersichtMin, Math.min(grund, f.spalte * 0.95));
}

// Höhe der Streifen: so viele Zeichen übereinander, wie ein Tag höchstens hat
function streifenHoehen(breite) {
  const g = zeichenGrundgroesse(breite);
  let oben = 0, unten = 0;
  for (const t of beispielwoche) {
    const z = zeichenAm(t);
    oben = Math.max(oben, z.oben.length);
    unten = Math.max(unten, z.unten.length);
  }
  const hoehe = n => n ? 2 * ZEICHEN.abstand + g * (1 + (n - 1) * ZEICHEN.versatz) : 0;
  return { oben: hoehe(oben), unten: hoehe(unten) };
}

// Jedes Zeichen genau über bzw. unter seinem Tag; mehrere Zeichen eines Tages
// stapeln sich vom Raster weg nach aussen, dicht und leicht überlappend.
// Ein Tag zeigt seine Zeichen, sobald er gezeichnet wird (bis und mit bisTag).
function zeichenZeichnen(f, bisTag) {
  const g = zeichenGroesse(f);
  const schritt = g * ZEICHEN.versatz;
  beispielwoche.forEach((t, i) => {
    if (i > bisTag) return;
    const x = tagX(i, f);
    if (x < -g || x > width + g) return;   // ausserhalb des Ausschnitts
    const z = zeichenAm(t);
    z.oben.forEach(([k, n], j) =>
      zeichenSetzen(zeichenBild(k, n), x, f.oben - BILD.innenRand - ZEICHEN.abstand - g / 2 - j * schritt, g));
    z.unten.forEach(([k, n], j) =>
      zeichenSetzen(zeichenBild(k, n), x, f.unten + BILD.innenRand + ZEICHEN.abstand + g / 2 + j * schritt, g));
  });
}

// SVG in eine Box (g × breiteFaktor breit, g hoch) einpassen, Seitenverhältnis bleibt
function zeichenSetzen(img, x, y, g) {
  if (!img.complete || !img.naturalWidth) return;
  const verhaeltnis = img.naturalWidth / img.naturalHeight;
  let w = g * ZEICHEN.breiteFaktor;
  let h = w / verhaeltnis;
  if (h > g) { h = g; w = h * verhaeltnis; }
  drawingContext.drawImage(img, x - w / 2, y - h / 2, w, h);
}

// Wie viele Tage beim Mitfahren nebeneinander sichtbar sind
function sichtbareTage(breite = width) {
  return breite < SICHTBARE_TAGE.grenzeBreite ? SICHTBARE_TAGE.handy : SICHTBARE_TAGE.gross;
}

// Gemeinsame Zeichenfläche für beide Y-Achsen.
// p: Fortschritt in Tagen; uebersicht: false = Ausschnitt, der mitfährt (Bewegung an),
// true = alle Tage auf der ganzen Breite (Bewegung aus).
// versatz: x-Position des Anfangs von Tag 0 auf der Leinwand.
function flaeche(p = 0, uebersicht = true) {
  const links = rand();
  const rechts = width - rand();
  const streifen = streifenHoehen(width);
  const oben = streifen.oben + BILD.innenRand;
  const unten = height - streifen.unten - BILD.innenRand;
  // Übersicht: alle Tage auf der ganzen Breite.
  // Ausschnitt: breitere Spalten, Spitze fest bei spitzePosition – auch am Ende.
  const spalte = (rechts - links) / (uebersicht ? beispielwoche.length : sichtbareTage());
  const versatz = uebersicht ? links : width * spitzePosition - p * spalte;
  const stufe = (unten - oben) / STUFEN;
  const dicke = Math.min(stufe * BILD.bandAnteil, spalte * BILD.bandMaxSpalte);
  return {
    links, rechts, oben, unten,
    mitte: (oben + unten) / 2,
    spalte, stufe, versatz, uebersicht,
    // Punktraster fährt beim Mitfahren mit; in der Übersicht steht es
    rasterVersatz: uebersicht ? 0 : versatz - links,
    dicke,
    plateauHalb: (spalte * BILD.plateauAnteil) / 2
  };
}

function tagX(i, f) {
  return f.versatz + f.spalte * (i + 0.5);
}

// Primäre Y-Achse: Wert 0–1 → eine der 6 Stufen → Mitte ihres Bandes
function stufeVonWert(wert) {
  return Math.min(STUFEN - 1, Math.floor(wert * STUFEN));   // 0 … 5
}

function yStufe(stufe, f) {
  return f.unten - (stufe + 0.5) * f.stufe;
}

// Sekundäre Y-Achse: Stunde 0–24, Mitternacht in der Mitte
//   0 → Mitte, 12 → oben  |  12 → unten, 24 → Mitte
function yUhrzeit(h, f) {
  const halb = (f.unten - f.oben) / 2;
  if (h <= 12) return f.mitte - (h / 12) * halb;
  return f.unten - ((h - 12) / 12) * halb;
}

// Punktlinien: kräftig an den Stufengrenzen, fein dazwischen
function punktraster(f) {
  noStroke();
  const a = BILD.punktAbstand;
  for (let k = 0; k <= STUFEN * 2; k++) {
    const grenze = k % 2 === 0;
    const y = f.unten - (k / 2) * f.stufe;
    fill(grenze ? BILD.rasterGrob : BILD.rasterFein);
    const d = grenze ? 2.6 : 1.8;
    const schritt = grenze ? a : a * 2;
    const start = f.links + ((f.rasterVersatz % schritt) + schritt) % schritt;
    for (let x = start; x <= f.rechts + 0.5; x += schritt) {
      circle(x, y, d);
    }
  }
}

function mitternachtslinie(f) {
  stroke(BILD.mitternachtFarbe);
  strokeWeight(1);
  line(f.links, f.mitte, f.rechts, f.mitte);
}

// Ruhezeiten: senkrechte gelbe Säulen mit runden Enden – bis und mit Tag bisTag
function ruhezeitenZeichnen(f, bisTag) {
  stroke(BILD.ruheFarbe);
  strokeCap(ROUND);
  strokeWeight(Math.max(5, f.spalte * BILD.ruheBreiteAnteil));
  beispielwoche.forEach((t, i) => {
    if (!t.ruhe || i > bisTag) return;
    const x = tagX(i, f);
    for (const [von, bis] of [...(t.ruhe.nacht || []), ...(t.ruhe.tag || [])]) {
      for (const [a, b] of ruheStuecke(von, bis)) {
        line(x, yUhrzeit(a, f), x, yUhrzeit(b, f));
      }
    }
  });
}

// Zerlegt eine Ruhezeit in Stücke, die sich ohne Sprung zeichnen lassen.
// Mitternacht (Mitte) ist durchgehend; nur Mittag trennt (oberer ↔ unterer Rand).
const MITTAG_UNTEN = 12 + 1e-6;   // Mittag als Anfang der unteren Hälfte

function ruheStuecke(von, bis) {
  const ueberMitternacht = von > bis;
  const ueberMittag = ueberMitternacht
    ? (von < 12 || bis > 12)        // z. B. 11 → 3 oder 22 → 13
    : (von < 12 && bis > 12);       // z. B. 11 → 14
  if (!ueberMittag) return [[von, bis]];
  return [[von, 12], [MITTAG_UNTEN, bis]];
}

function symptomEbene() {
  if (!ebenenSpeicher || ebenenSpeicher.width !== width || ebenenSpeicher.height !== height) {
    if (ebenenSpeicher) ebenenSpeicher.remove();
    ebenenSpeicher = createGraphics(width, height);
    ebenenSpeicher.pixelDensity(pixelDensity());
  }
  return ebenenSpeicher;
}

// Symptom: glattes, breites Band. Pro Tag ein waagrechtes Stück auf der Stufe,
// dazwischen ein schräger Wechsel zum nächsten Tag. Keine Kreise; auch die
// wachsende Spitze endet rund (strokeCap ROUND).
// bisX: Das Band ist nur bis hierher gewachsen (Infinity = ganz).
function symptomZeichnen(g, s, f, bisX = Infinity) {
  const halb = f.plateauHalb;

  // Zusammenhängende Abschnitte eingetragener Tage; fehlender Wert = Lücke
  const abschnitte = [];
  let aktuell = [];
  beispielwoche.forEach((t, i) => {
    const w = t.symptome[s.id];
    if (w === null || w === undefined) {
      if (aktuell.length) abschnitte.push(aktuell);
      aktuell = [];
      return;
    }
    const x = tagX(i, f);
    const y = yStufe(stufeVonWert(w), f);
    aktuell.push([x - halb, y], [x + halb, y]);
  });
  if (aktuell.length) abschnitte.push(aktuell);

  const gewachsen = abschnitte.map(punkte => abschneiden(punkte, bisX)).filter(p => p.length > 1);

  // Einzelne Stücke mit runden Enden statt eines Pfads: Bei steilen Wechseln
  // erzeugt der Canvas-Pfad sonst innen eine weisse Kerbe. Da jedes Symptom
  // auf eigener Ebene in einer Deckfarbe liegt, bleiben die Überlappungen unsichtbar.
  for (const punkte of gewachsen) {
    g.push();
    g.stroke(s.farbe);
    g.strokeWeight(f.dicke);
    g.strokeCap(ROUND);
    g.noFill();
    for (let i = 0; i < punkte.length - 1; i++) {
      const [x1, y1] = punkte[i];
      const [x2, y2] = punkte[i + 1];
      g.line(x1, y1, x2, y2);
    }
    g.pop();
    g.push();
    innenwinkelSchliessen(g, punkte, f.dicke, s.farbe);
    g.pop();
  }
}

// Punkte bis zur Stelle bisX; das letzte Stück endet dort (auf der Linie dazwischen).
// Ein abgeschnittener Punkt belegt denselben Platz in der Liste wie der ganze –
// so bleibt die Paarung Anfang/Ende pro Tag für innenwinkelSchliessen erhalten.
function abschneiden(punkte, bisX) {
  const ergebnis = [];
  for (let k = 0; k < punkte.length; k++) {
    const [x, y] = punkte[k];
    if (x <= bisX) { ergebnis.push(punkte[k]); continue; }
    if (k > 0 && bisX > punkte[k - 1][0]) {
      const [qx, qy] = punkte[k - 1];
      const a = (bisX - qx) / (x - qx);
      ergebnis.push([bisX, qy + a * (y - qy)]);
    }
    break;
  }
  return ergebnis;
}

// Bei Tal oder Gipfel (beide Nachbartage auf derselben Seite) ist das waagrechte
// Stück kürzer als das Band breit – die Innenkanten der beiden Schrägen treffen sich
// erst oberhalb davon, dazwischen bliebe eine weisse Kerbe. Diese Fläche füllen:
// zwischen den Mittellinien bis zum Treffpunkt M der Innenkanten.
function innenwinkelSchliessen(g, punkte, dicke, farbe) {
  const r = dicke / 2;
  g.fill(farbe);
  g.stroke(farbe);          // dünne Kontur gleicher Farbe gegen Kantenglättungs-Haarlinien
  g.strokeWeight(1.5);
  g.strokeJoin(ROUND);
  // punkte = [L0, R0, L1, R1, …] – je Tag Anfang und Ende des waagrechten Stücks
  for (let i = 2; i + 2 < punkte.length; i += 2) {
    const P = punkte[i - 1], A = punkte[i], B = punkte[i + 1], N = punkte[i + 2];
    const seiteP = Math.sign(P[1] - A[1]);
    const seiteN = Math.sign(N[1] - B[1]);
    if (seiteP === 0 || seiteP !== seiteN) continue;

    const u1 = einheit(P[0] - A[0], P[1] - A[1]);
    const u2 = einheit(N[0] - B[0], N[1] - B[1]);
    const n1 = nachInnen([-u1[1], u1[0]], B[0] - A[0], B[1] - A[1]);
    const n2 = nachInnen([-u2[1], u2[0]], A[0] - B[0], A[1] - B[1]);

    // Innenkanten: A + r·n1 + t·u1  und  B + r·n2 + s·u2
    const a = [A[0] + r * n1[0], A[1] + r * n1[1]];
    const b = [B[0] + r * n2[0], B[1] + r * n2[1]];
    const nenner = u1[0] * u2[1] - u1[1] * u2[0];
    if (Math.abs(nenner) < 1e-9) continue;
    const t = ((b[0] - a[0]) * u2[1] - (b[1] - a[1]) * u2[0]) / nenner;
    const sP = ((b[0] - a[0]) * u1[1] - (b[1] - a[1]) * u1[0]) / nenner;
    const laenge1 = Math.hypot(P[0] - A[0], P[1] - A[1]);
    const laenge2 = Math.hypot(N[0] - B[0], N[1] - B[1]);

    if (t <= 0 || sP <= 0) {
      // Die Innenkanten treffen sich erst unterhalb der Kante des waagrechten
      // Stücks: Die Öffnung hätte dort einen flachen Boden (Schlitz).
      // Stattdessen läuft sie spitz auf die Mitte dieser Kante zu.
      spitzerBoden(g, a, u1, b, u2, A[1] + seiteP * r, seiteP * r, laenge1, laenge2);
      continue;
    }
    if (t > laenge1 || sP > laenge2) continue;

    const M = [a[0] + t * u1[0], a[1] + t * u1[1]];
    g.beginShape();
    g.vertex(A[0], A[1]);
    g.vertex(B[0], B[1]);
    g.vertex(B[0] + sP * u2[0], B[1] + sP * u2[1]);
    g.vertex(M[0], M[1]);
    g.vertex(A[0] + t * u1[0], A[1] + t * u1[1]);
    g.endShape(CLOSE);
  }
}

// a/u1, b/u2: Innenkanten der beiden Schrägen; yKante: Innenkante des waagrechten
// Stücks; schritt: Höhe (mit Richtung), über die die Öffnung spitz zuläuft
function spitzerBoden(g, a, u1, b, u2, yKante, schritt, laenge1, laenge2) {
  const aufKante1 = y => (y - a[1]) / u1[1];
  const aufKante2 = y => (y - b[1]) / u2[1];
  const t0 = aufKante1(yKante), t1 = aufKante1(yKante + schritt);
  const s0 = aufKante2(yKante), s1 = aufKante2(yKante + schritt);
  if (t1 > laenge1 || s1 > laenge2) return;
  const X1 = [a[0] + t0 * u1[0], yKante];
  const L  = [a[0] + t1 * u1[0], yKante + schritt];
  const X2 = [b[0] + s0 * u2[0], yKante];
  const R  = [b[0] + s1 * u2[0], yKante + schritt];
  const Q  = [(X1[0] + X2[0]) / 2, yKante];
  g.triangle(X1[0], X1[1], L[0], L[1], Q[0], Q[1]);
  g.triangle(X2[0], X2[1], R[0], R[1], Q[0], Q[1]);
}

function einheit(x, y) {
  const l = Math.hypot(x, y);
  return [x / l, y / l];
}

function nachInnen(n, zuX, zuY) {
  return (n[0] * zuX + n[1] * zuY) >= 0 ? n : [-n[0], -n[1]];
}

// ---------- Text rund ums Bild (HTML, eine Schrift) ----------

// Kurze Textbeschreibung für Screenreader – in Worten, ohne Zahlen
function beschreibung() {
  const liste = symptome.map(s => s.name);
  const namen = liste.length > 1
    ? `${liste.slice(0, -1).join(", ")} und ${liste[liste.length - 1]}`
    : liste.join("");
  const tagName = { Mo: "Montag", Di: "Dienstag", Mi: "Mittwoch", Do: "Donnerstag", Fr: "Freitag", Sa: "Samstag", So: "Sonntag" };
  const luecken = [];
  for (const s of symptome) {
    beispielwoche.forEach(t => {
      if (t.symptome[s.id] === null || t.symptome[s.id] === undefined) {
        const woche = Math.floor(beispielwoche.indexOf(t) / 7) + 1;
        luecken.push(`${s.name} am ${tagName[t.tag] || t.tag} in Woche ${woche}`);
      }
    });
  }
  const wochen = Math.ceil(beispielwoche.length / 7);
  const zeitraum = wochen === 1 ? "einer Woche" : `von ${["", "einer", "zwei", "drei", "vier", "fünf"][wochen] || wochen} Wochen`;
  let text = `Bild ${zeitraum}, jeweils von Montag bis Sonntag. Breite farbige Bänder zeigen ${namen} im Verlauf. ` +
             `Gelbe Säulen zeigen die Ruhezeiten; die Nacht liegt in der Mitte des Bildes.`;
  if (luecken.length) {
    text += ` Nicht eingetragen: ${luecken.join(", ")}.`;
  }
  text += ` Zeichen über dem Bild zeigen Medikamente und Ereignisse, Zeichen unter dem Bild Beschwerden.`;
  text += zeichenBeschreibung(tagName);
  return text;
}

// Zeichen in Worten, pro Woche: «Woche 1: Kopfschmerzen am Mittwoch; Bewegung am Montag und Samstag; …»
// Was an allen eingetragenen Tagen einer Woche vorkommt, heisst «jeden Tag».
function zeichenBeschreibung(tagName) {
  const aufzaehlen = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}` : l.join("");
  let text = "";
  for (let w = 0; w * 7 < beispielwoche.length; w++) {
    const woche = beispielwoche.slice(w * 7, w * 7 + 7);
    const eingetragen = woche.filter(t => Object.values(t.symptome).some(v => v !== null && v !== undefined)
      || zeichenAm(t).alle.length);
    const teile = [];
    for (const [kategorie, titel] of [["beschwerden", "Beschwerden"], ["ereignisse", "Ereignisse"], ["medikamente", "Medikamente"]]) {
      const tageProName = new Map();
      for (const t of woche) {
        for (const name of t[kategorie] || []) {
          if (!tageProName.has(name)) tageProName.set(name, []);
          tageProName.get(name).push(t);
        }
      }
      if (!tageProName.size) continue;
      const eintraege = [...tageProName].map(([name, tage]) =>
        tage.length === eingetragen.length && tage.length > 1
          ? `${name} jeden Tag`
          : `${name} am ${aufzaehlen(tage.map(t => tagName[t.tag] || t.tag))}`);
      teile.push(`${titel}: ${aufzaehlen(eintraege)}`);
    }
    if (teile.length) text += ` Woche ${w + 1}: ${teile.join("; ")}.`;
  }
  return text;
}

// Wochentage und Wochen als HTML unter dem Bild – dieselbe Schrift wie die Seite.
// Sie fahren mit dem Bild mit (beschriftungAusrichten, bei jedem Zeichnen).
// Ausschnitt: Kürzel pro Tag und darunter «Woche 1» … am Wochenanfang.
// Übersicht: nur «Woche 1» … mittig unter jeder Woche (Kürzel passen nicht nebeneinander).
let tagEtiketten = [];
let wochenEtiketten = [];

function tageAufbauen() {
  const liste = document.getElementById("tage");
  liste.innerHTML = "";
  tagEtiketten = beispielwoche.map(t => {
    const li = document.createElement("li");
    li.className = "tag";
    li.textContent = t.tag;
    liste.append(li);
    return li;
  });
  wochenEtiketten = Array.from({ length: Math.ceil(beispielwoche.length / 7) }, (_, w) => {
    const li = document.createElement("li");
    li.className = "woche";
    li.textContent = `Woche ${w + 1}`;
    liste.append(li);
    return li;
  });
}

// klingt: Tag, der gerade klingt (nur bei Bewegung aus) – seine Beschriftung ist fett
// und auch in der Übersicht sichtbar, wo die übrigen Tageskürzel ausgeblendet sind.
function beschriftungAusrichten(f, klingt = null) {
  tagEtiketten.forEach((li, i) => {
    li.style.transform = `translateX(${tagX(i, f).toFixed(1)}px) translateX(-50%)`;
    li.style.opacity = (!f.uebersicht || i === klingt) ? "1" : "0";
    li.classList.toggle("klingt", i === klingt);
  });
  wochenEtiketten.forEach((li, w) => {
    const anfang = f.versatz + w * 7 * f.spalte;
    const ende = f.versatz + Math.min(beispielwoche.length, (w + 1) * 7) * f.spalte;
    const breite = li._breite || (li._breite = li.offsetWidth);   // einmal messen
    const x = f.uebersicht
      ? (anfang + ende) / 2 - breite / 2                          // Übersicht: mittig unter der Woche
      : Math.min(Math.max(anfang, f.links), ende - breite);      // Ausschnitt: bleibt am linken Rand stehen, solange die Woche sichtbar ist
    li.style.transform = `translateX(${x.toFixed(1)}px)`;
  });
}

function legendeAufbauen() {
  const legende = document.getElementById("legende");
  legende.innerHTML = "";
  const eintraege = [
    ...symptome.map(s => ({ name: s.name, farbe: s.farbe, art: "band" })),
    { name: "Ruhezeiten", farbe: BILD.ruheFarbe, art: "saeule" }
  ];
  for (const e of eintraege) {
    const eintrag = document.createElement("span");
    eintrag.className = "legende-eintrag";
    const farbe = document.createElement("span");
    farbe.className = `legende-farbe legende-${e.art}`;
    farbe.style.background = e.farbe;
    farbe.setAttribute("aria-hidden", "true");
    eintrag.append(farbe, document.createTextNode(e.name));
    legende.append(eintrag);
  }
}

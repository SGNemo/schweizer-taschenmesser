/**
 * Extra search words per tool (QA round 8, R6): people look for "Screenshot", the tool is called "Bildschirmfoto".
 * German and English terms side by side, matched after `normalize` (no case, no umlauts), as a prefix of a word or
 * as part of it. Keyed by tool id, so a renamed tool keeps its words.
 */
export const TOOL_SYNONYMS: Readonly<Record<string, string>> = {
  calc: 'taschenrechner rechner calculator rechnen',
  currency: 'waehrung wechselkurs geld euro dollar exchange rate money',
  dates: 'datum kalender tage zwischen date difference',
  dev: 'entwickler developer json base64 hash uuid',
  dice: 'wuerfel zufall random coin muenze',
  diff: 'vergleich unterschied vergleichen compare text',
  image: 'bild foto grafik picture photo resize verkleinern',
  pdf: 'dokument zusammenfuegen merge',
  qr: 'qr-code barcode code scannen scan',
  regex: 'regulaer regulaere ausdruecke muster pattern',
  screenshot: 'screenshot screen capture bildschirm aufnahme',
  text: 'zaehlen woerter zeichen word count',
  timer: 'stoppuhr countdown wecker stopwatch uhr',
  timezones: 'zeitzone zeitzonen weltzeit uhrzeit time zone',
  units: 'umrechner umrechnen einheiten laenge gewicht convert converter',
};

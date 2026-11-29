/**
 * disciplineConfig.js
 * Zentrale Konfiguration und Mapping-Tabelle für alle Boomerang-Disziplinen
 * und deren historische Schreibweisen (Aliases).
 */

const DISCIPLINE_CONFIG = {
  "Fast-Catch": {
    name: "Fast Catch",
    aliases: [
      "fast catch",
      "fastcatch",
      "fc",
      "fast-catch",
      "fast.catch",
      "f.c."
    ],
    scoringType: "time_ascending" 
  },

  "MTA-100": {
    name: "Maximum Time Aloft (100m)",
    aliases: [
      "mta",
      "mta-100",
      "maximum time aloft",
      "mta 100",
      "m",
      "mta100"
    ],
    scoringType: "time_descending" 
  },

  "Accuracy": {
    name: "Accuracy",
    aliases: [
      "accuracy",
      "acc",
      "genauigkeit",
      "zielwerfen",
      "ziel"
    ],
    scoringType: "points_descending" 
  },

  "Aussie-Round": {
    name: "Aussie Round",
    aliases: [
      "aussie round",
      "aussieround",
      "aussie",
      "ar",
      "aussie-round"
    ],
    scoringType: "points_descending"
  },

  "Endurance": {
    name: "Endurance",
    aliases: [
      "endurance",
      "end",
      "ausdauer",
      "endurance catches"
    ],
    scoringType: "points_descending"
  },

  "Trick-Catch": {
    name: "Trick Catch",
    aliases: [
      "trick catch",
      "trickcatch",
      "tc",
      "trick-catch"
    ],
    scoringType: "points_descending"
  }
};

/**
 * Normalisiert einen rohen Tabellen-Header in den standardisierten Disziplin-Schlüssel.
 * Ignoriert Groß-/Kleinschreibung und filtert Standard-Meta-Spalten heraus.
 */
function normalizeDiscipline(rawHeader) {
  if (!rawHeader) return null;
  
  var clean = rawHeader.toLowerCase().trim();

  // Spalten, die keine Disziplinen sind, ignorieren
  var ignoreList = [
    "start-nr.", "start-nbr.", "startnr", "start nr", 
    "name", "teilnehmer", "competitor", "vorname", "nachname",
    "platz", "rank", "total", "gesamt", "punkte", "points", "punktzahl"
  ];
  
  if (ignoreList.includes(clean)) {
    return null; 
  }

  // Aliase durchsuchen
  for (var standardKey in DISCIPLINE_CONFIG) {
    if (DISCIPLINE_CONFIG.hasOwnProperty(standardKey)) {
      var configEntry = DISCIPLINE_CONFIG[standardKey];
      if (configEntry.aliases.includes(clean)) {
        return standardKey; 
      }
    }
  }

  // Falls der Header unbekannt ist, geben wir ihn zurück, damit wir ihn sehen
  return rawHeader.trim();
}
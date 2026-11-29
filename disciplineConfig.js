/**
 * disciplineConfig.js
 * Zentrales Mapping aller historischen Schreibweisen und offiziellen Regelwerks-Benchmarks.
 */

var DisciplineConfig = {
  definitions: {
    "fast_catch": {
      names: ["fast catch", "fast-catch", "fastcatch", "fc"],
      isMinBest: true,
      benchmarkVal: 15, // MIN = 15s
      maxPoints: null   // Mehr als 1000P möglich
    },
    "mta": {
      names: ["mta", "mta 100", "mta100", "mta-unlimited", "mta unl", "mta-unl.", "maximum time aloft"],
      isMinBest: false,
      benchmarkVal: 50, // MAX = 50s
      maxPoints: 1000   // Gedeckelt bei 1000P
    },
    "endurance": {
      names: ["endurance", "end", "dauerfang"],
      isMinBest: false,
      benchmarkVal: 80, // MAX = 80 Fänge
      maxPoints: null   // Mehr als 1000P möglich
    },
    "tapir": {
      names: ["tapir terror", "tapir", "running"],
      isMinBest: false,
      benchmarkVal: 90, // MAX = 90
      maxPoints: null   // Mehr als 1000P möglich
    },
    "aussie_40": {
      names: ["aussie-round-40", "aussie40", "aussie round 40", "aussie-40"],
      isMinBest: false,
      benchmarkVal: 90, // MAX = 90
      maxPoints: 1000
    },
    "aussie_30": {
      names: ["aussie-round-30", "aussie30", "aussie round 30", "aussie-30"],
      isMinBest: false,
      benchmarkVal: 80, // MAX = 80
      maxPoints: 1000
    },
    "aussie_standard": {
      names: ["aussie-round 50", "aussie 50", "aussie-round50", "aussie50", "aussie-round", "aussie round", "aussie"],
      isMinBest: false,
      benchmarkVal: 100, // MAX = 100
      maxPoints: 1000
    },
    "trick_catch_50": {
      names: ["trick-catch 50", "trickcatch 50", "trick-ctach 50", "trickcatch50", "trick-catch 50p"],
      isMinBest: false,
      benchmarkVal: 50, // MAX = 50
      maxPoints: 1000
    },
    "trick_catch_100": {
      names: ["trick-catch", "trickcatch", "trick catch", "trick-doubling", "trick doubling", "trickdoubling", "doubling"],
      isMinBest: false,
      benchmarkVal: 100, // MAX = 100
      maxPoints: 1000
    },
    "accuracy_50": {
      names: ["accuracy 50", "accuracy50", "acc 50", "genauigkeit 50"],
      isMinBest: false,
      benchmarkVal: 50, // MAX = 50
      maxPoints: 1000
    },
    "accuracy_100": {
      names: ["accuracy", "acc-100", "accuracy100", "accuracy 100", "acc", "genauigkeit"],
      isMinBest: false,
      benchmarkVal: 100, // MAX = 100
      maxPoints: 1000
    }
  },

  /**
   * Prüft einen rohen Spaltennamen und gibt die passende Konfiguration zurück.
   */
  getConfigForDiscipline: function(headerName) {
    var clean = (headerName || "").trim().toLowerCase().replace(/\s+/g, " ");

    for (var key in this.definitions) {
      if (this.definitions.hasOwnProperty(key)) {
        var def = this.definitions[key];
        for (var i = 0; i < def.names.length; i++) {
          // Exakter Treffer oder enthält den Alias als Teilstring
          if (clean === def.names[i] || clean.includes(def.names[i])) {
            return def;
          }
        }
      }
    }

    // Fallback für unbekannte Disziplinen
    return {
      isMinBest: clean.includes("fast") || clean.includes("fc"),
      benchmarkVal: 100,
      maxPoints: null
    };
  }
};

window.DisciplineConfig = DisciplineConfig;

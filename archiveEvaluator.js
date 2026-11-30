/**
 * archiveEvaluator.js
 * Inklusive integrierter Disziplin-Konfiguration (Mapping & Benchmarks) 
 * sowie Nationalität, Geschlecht und offiziellem RSS-Modus.
 */

/**
 * Interne Konfiguration für Disziplinen, Aliases und offizielle RSS-Regeln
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

  getConfigForDiscipline: function(headerName) {
    var clean = (headerName || "").trim().toLowerCase().replace(/\s+/g, " ");

    for (var key in this.definitions) {
      if (this.definitions.hasOwnProperty(key)) {
        var def = this.definitions[key];
        for (var i = 0; i < def.names.length; i++) {
          if (clean === def.names[i] || clean.includes(def.names[i])) {
            return def;
          }
        }
      }
    }

    // Fallback für sonstige/unbekannte Disziplinen
    return {
      isMinBest: clean.includes("fast") || clean.includes("fc"),
      benchmarkVal: 100,
      maxPoints: null
    };
  }
};

var ArchiveEvaluator = {

  /**
   * Zentraler Einstiegspunkt für die Auswertung.
   */
  evaluateDiscipline: function(tournament, disciplineQuery, systemMode) {
    if (!tournament || !tournament.headers || !tournament.rows) {
      return { error: "Ungültige Turnierdaten" };
    }

    var cleanQuery = (disciplineQuery || "").trim().toLowerCase();
    systemMode = systemMode || "rank"; // Standard: Rang-basiert
    
    if (cleanQuery === "gesamt" || cleanQuery === "overall") {
      return this.evaluateOverall(tournament, systemMode);
    }

    var colIndex = -1;
    var matchedHeaderName = "";
    
    for (var i = 4; i < tournament.headers.length; i++) {
      var h = tournament.headers[i];
      if (h && h.trim().toLowerCase() === disciplineQuery.trim().toLowerCase()) {
        colIndex = i;
        matchedHeaderName = h;
        break;
      }
    }

    if (colIndex === -1) {
      return { error: "Disziplin '" + disciplineQuery + "' wurde in diesem Turnier nicht gefunden." };
    }

    return this.evaluateSingleDisciplineCol(tournament, colIndex, matchedHeaderName, systemMode);
  },

  /**
   * Hilfsfunktion für Einzeldisziplin (unterstützt Rank und RSS)
   */
  evaluateSingleDisciplineCol: function(tournament, colIndex, headerName, systemMode) {
    systemMode = systemMode || "rank";
    var config = DisciplineConfig.getConfigForDiscipline(headerName);

    var scoringType = "points_descending";
    var lowerHeader = headerName.toLowerCase();
    
    if (lowerHeader.includes("fast") || lowerHeader === "fc" || lowerHeader.includes("fast-catch")) {
      scoringType = "fast_catch";
    } else if (lowerHeader.includes("time") || lowerHeader.includes("sek") || lowerHeader.includes("mta")) {
      scoringType = "time_descending";
    } else if (lowerHeader.includes("tapir") || lowerHeader.includes("running")) {
      scoringType = "time_ascending";
    }

    var participants = [];

    tournament.rows.forEach(function(row) {
      var startNum = (row[0] || "").trim();
      var name = (row[1] || "").trim();
      var rawValue = (row[colIndex] || "").trim();

      if (!name || name === "") return;

      var status = parseStatus(rawValue, scoringType);

      var rssPoints = 0;
      if (systemMode === "rss") {
        if (status.type === "np") {
          rssPoints = -200;
        } else if (status.type === "dq") {
          rssPoints = -300;
        } else if (status.type === "zero_catch") {
          rssPoints = 0;
        } else if (status.type === "valid") {
          var score = status.effectiveScore;
          if (config.isMinBest) {
            if (score > 0) {
              rssPoints = 500 * Math.log10(1 + 99 * (config.benchmarkVal / score));
            }
          } else {
            rssPoints = 500 * Math.log10(1 + 99 * (score / config.benchmarkVal));
            if (config.maxPoints && rssPoints > config.maxPoints) {
              rssPoints = config.maxPoints;
            }
          }
        }
      }

      participants.push({
        startNum: startNum,
        name: name,
        rawValue: rawValue,
        status: status.type,
        parsedVal: status.val,
        catches: status.catches,
        effectiveScore: status.effectiveScore,
        rssPoints: Math.round(rssPoints * 10) / 10
      });
    });

    participants.sort(function(a, b) {
      if (a.status !== b.status) {
        if (a.status === "valid") return -1;
        if (b.status === "valid") return 1;
        if (a.status === "zero_catch") return -1;
        if (b.status === "zero_catch") return 1;
        if (a.status === "np" && b.status === "dq") return -1;
        if (a.status === "dq" && b.status === "np") return 1;
      }

      if (a.status === "dq" || a.status === "np") {
        return a.name.localeCompare(b.name);
      }
      if (a.status === "zero_catch") {
        return a.name.localeCompare(b.name);
      }

      if (systemMode === "rss") {
        if (b.rssPoints !== a.rssPoints) return b.rssPoints - a.rssPoints;
        return a.name.localeCompare(b.name);
      }

      if (scoringType === "fast_catch" || scoringType === "time_ascending") {
        if (a.effectiveScore !== b.effectiveScore) return a.effectiveScore - b.effectiveScore;
        if (b.catches !== a.catches) return b.catches - a.catches;
        return a.name.localeCompare(b.name);
      } else {
        if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
        return a.name.localeCompare(b.name);
      }
    });

    var rankedParticipants = [];
    var i = 0;
    
    while (i < participants.length) {
      var curr = participants[i];

      var tieGroup = [curr];
      var j = i + 1;
      while (j < participants.length) {
        var next = participants[j];
        var isTie = false;
        
        if (curr.status === "np" && next.status === "np") {
          isTie = true;
        } else if (curr.status === "dq" && next.status === "dq") {
          isTie = true;
        } else if (systemMode === "rss") {
          isTie = (next.status === curr.status && next.rssPoints === curr.rssPoints);
        } else {
          isTie = (next.status === curr.status && next.effectiveScore === curr.effectiveScore);
          if (scoringType === "fast_catch") {
            isTie = isTie && (next.catches === curr.catches);
          }
        }

        if (isTie) {
          tieGroup.push(next);
          j++;
        } else {
          break;
        }
      }

      var sumRanks = 0;
      for (var t = 0; t < tieGroup.length; t++) {
        sumRanks += (i + 1 + t);
      }
      var avgRank = sumRanks / tieGroup.length;
      var assignedRank = i + 1;

      for (var t = 0; t < tieGroup.length; t++) {
        rankedParticipants.push({
          rank: assignedRank,
          name: tieGroup[t].name,
          result: tieGroup[t].rawValue,
          rankPoints: Math.round(avgRank * 100) / 100,
          rssPoints: tieGroup[t].rssPoints
        });
      }

      i = j;
    }

    return {
      isOverall: false,
      disciplineKey: headerName,
      systemMode: systemMode,
      rankings: rankedParticipants
    };
  },

  /**
   * Gesamtwertung (Overall)
   */
  evaluateOverall: function(tournament, systemMode) {
    systemMode = systemMode || "rank";

    var disciplineHeaders = [];
    for (var c = 4; c < tournament.headers.length; c++) {
      var h = (tournament.headers[c] || "").trim();
      if (h !== "") {
        disciplineHeaders.push({ name: h, index: c });
      }
    }

    if (disciplineHeaders.length === 0) {
      return { error: "Keine Disziplinen ab Spalte 4 für die Gesamtwertung gefunden." };
    }

    var competitorsMap = {};

    tournament.rows.forEach(function(row) {
      var startNum = (row[0] || "").trim();
      var name = (row[1] || "").trim();
      var nat = (row[2] || "").trim();   // Spalte für Nationalität
      var gender = (row[3] || "").trim(); // Spalte für Geschlecht

      if (!name || name === "") return;

      competitorsMap[name] = {
        startNum: startNum,
        name: name,
        nat: nat,
        gender: gender,
        originalRow: row,
        sumScore: 0,
        disciplineDetails: {}
      };
    });

    var self = this;

    if (systemMode === "rank") {
      disciplineHeaders.forEach(function(disc) {
        var scoringType = "points_descending";
        var lowerHeader = disc.name.toLowerCase();
        if (lowerHeader.includes("fast") || lowerHeader === "fc" || lowerHeader.includes("fast-catch")) {
          scoringType = "fast_catch";
        } else if (lowerHeader.includes("time") || lowerHeader.includes("sek") || lowerHeader.includes("mta")) {
          scoringType = "time_descending";
        } else if (lowerHeader.includes("tapir") || lowerHeader.includes("running")) {
          scoringType = "time_ascending";
        }

        var participants = [];
        tournament.rows.forEach(function(row) {
          var name = (row[1] || "").trim();
          if (!name || !competitorsMap[name]) return;
          var rawVal = (row[disc.index] || "").trim();
          var status = parseStatus(rawVal, scoringType);

          participants.push({
            name: name,
            rawValue: rawVal,
            status: status.type,
            effectiveScore: status.effectiveScore,
            catches: status.catches
          });
        });

        participants.sort(function(a, b) {
          if (a.status !== b.status) {
            if (a.status === "valid") return -1;
            if (b.status === "valid") return 1;
            if (a.status === "zero_catch") return -1;
            if (b.status === "zero_catch") return 1;
            if (a.status === "np" && b.status === "dq") return -1;
            if (a.status === "dq" && b.status === "np") return 1;
          }
          if (a.status === "dq" || a.status === "np") {
            return a.name.localeCompare(b.name);
          }
          if (a.status === "zero_catch") {
            return a.name.localeCompare(b.name);
          }
          if (scoringType === "fast_catch" || scoringType === "time_ascending") {
            if (a.effectiveScore !== b.effectiveScore) return a.effectiveScore - b.effectiveScore;
            if (b.catches !== a.catches) return b.catches - a.catches;
            return a.name.localeCompare(b.name);
          } else {
            if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
            return a.name.localeCompare(b.name);
          }
        });

        var i = 0;
        var disciplineMap = {};

        while (i < participants.length) {
          var curr = participants[i];

          var tieGroup = [curr];
          var j = i + 1;
          while (j < participants.length) {
            var next = participants[j];
            var isTie = false;

            if (curr.status === "np" && next.status === "np") {
              isTie = true;
            } else if (curr.status === "dq" && next.status === "dq") {
              isTie = true;
            } else {
              isTie = (next.status === curr.status && next.effectiveScore === curr.effectiveScore);
              if (scoringType === "fast_catch") {
                isTie = isTie && (next.catches === curr.catches);
              }
            }

            if (isTie) {
              tieGroup.push(next);
              j++;
            } else {
              break;
            }
          }

          var sumRanks = 0;
          for (var t = 0; t < tieGroup.length; t++) {
            sumRanks += (i + 1 + t);
          }
          var avgRank = sumRanks / tieGroup.length;
          var assignedRank = i + 1;

          for (var t = 0; t < tieGroup.length; t++) {
            disciplineMap[tieGroup[t].name] = {
              result: tieGroup[t].rawValue,
              rank: assignedRank, 
              points: Math.round(avgRank * 100) / 100 
            };
          }

          i = j;
        }

        tournament.rows.forEach(function(row) {
          var name = (row[1] || "").trim();
          if (!name || !competitorsMap[name]) return;

          var discData = disciplineMap[name] || { result: "-", rank: participants.length, points: participants.length };
          competitorsMap[name].disciplineDetails[disc.name] = discData;
          competitorsMap[name].sumScore += discData.points;
        });
      });

      var overallList = [];
      for (var name in competitorsMap) {
        if (competitorsMap.hasOwnProperty(name)) {
          overallList.push(competitorsMap[name]);
        }
      }

      overallList.sort(function(a, b) {
        if (a.sumScore !== b.sumScore) {
          return a.sumScore - b.sumScore;
        }
        return a.name.localeCompare(b.name);
      });

      var finalRankings = [];
      var currentRank = 1;
      for (var k = 0; k < overallList.length; k++) {
        var curr = overallList[k];
        if (k > 0 && curr.sumScore !== overallList[k - 1].sumScore) {
          currentRank = k + 1;
        }
        finalRankings.push({
          overallRank: currentRank,
          startNum: curr.startNum,
          name: curr.name,
          nat: curr.nat,
          gender: curr.gender,
          originalRow: curr.originalRow,
          totalPoints: Math.round(curr.sumScore * 100) / 100,
          disciplineRanksMap: curr.disciplineDetails
        });
      }

      var customHeaders = ["Rank", tournament.headers[0] || "Start-Nbr.", tournament.headers[1] || "Participants", "NA", "CA", "Total"];
      disciplineHeaders.forEach(function(disc) {
        customHeaders.push(disc.name);
      });

      return {
        isOverall: true,
        systemMode: "rank",
        disciplineKey: "Overall (Rang-basiert)",
        customHeaders: customHeaders,
        disciplineHeaders: disciplineHeaders,
        rankings: finalRankings
      };

    } else {
      // --- RSS (Relative Scoring System mit integrierter DisciplineConfig) ---
      disciplineHeaders.forEach(function(disc) {
        var config = DisciplineConfig.getConfigForDiscipline(disc.name);

        tournament.rows.forEach(function(row) {
          var name = (row[1] || "").trim();
          if (!name || !competitorsMap[name]) return;

          var rawVal = (row[disc.index] || "").trim();
          var status = parseStatus(rawVal, disc.name);
          var rssPoints = 0;

          if (status.type === "np") {
            rssPoints = -200;
          } else if (status.type === "dq") {
            rssPoints = -300;
          } else if (status.type === "zero_catch") {
            rssPoints = 0;
          } else if (status.type === "valid") {
            var score = status.effectiveScore;
            
            if (config.isMinBest) {
              if (score > 0) {
                rssPoints = 500 * Math.log10(1 + 99 * (config.benchmarkVal / score));
              }
            } else {
              rssPoints = 500 * Math.log10(1 + 99 * (score / config.benchmarkVal));
              
              if (config.maxPoints && rssPoints > config.maxPoints) {
                rssPoints = config.maxPoints;
              }
            }
          }

          competitorsMap[name].disciplineDetails[disc.name] = { result: rawVal, rank: 0, points: Math.round(rssPoints * 10) / 10 };
          competitorsMap[name].sumScore += rssPoints;
        });
      });

      var overallListRss = [];
      for (var name in competitorsMap) {
        if (competitorsMap.hasOwnProperty(name)) {
          overallListRss.push(competitorsMap[name]);
        }
      }

      overallListRss.sort(function(a, b) {
        if (b.sumScore !== a.sumScore) {
          return b.sumScore - a.sumScore;
        }
        return a.name.localeCompare(b.name);
      });

      var finalRankingsRss = [];
      var currentRankRss = 1;
      for (var rIdx = 0; rIdx < overallListRss.length; rIdx++) {
        var currRss = overallListRss[rIdx];
        if (rIdx > 0 && currRss.sumScore !== overallListRss[rIdx - 1].sumScore) {
          currentRankRss = rIdx + 1;
        }
        finalRankingsRss.push({
          overallRank: currentRankRss,
          startNum: currRss.startNum,
          name: currRss.name,
          nat: currRss.nat,
          gender: currRss.gender,
          originalRow: currRss.originalRow,
          totalPoints: Math.round(currRss.sumScore * 10) / 10,
          disciplineRanksMap: currRss.disciplineDetails
        });
      }

      var customHeadersRss = ["Rank", tournament.headers[0] || "Start-Nbr.", tournament.headers[1] || "Participants", "NA", "CA", "Total"];
      disciplineHeaders.forEach(function(disc) {
        customHeadersRss.push(disc.name);
      });

      return {
        isOverall: true,
        systemMode: "rss",
        disciplineKey: "Overall (Relative Scoring System)",
        customHeaders: customHeadersRss,
        disciplineHeaders: disciplineHeaders,
        rankings: finalRankingsRss
      };
    }
  }
};

/**
 * Hilfsfunktion zum Parsen von Status und Werten aus Zellen
 */
function parseStatus(rawVal, disciplineName) {
  if (!rawVal || rawVal === "" || rawVal === "-") {
    return { type: "np", val: 0, catches: 0, effectiveScore: 0 };
  }

  var clean = rawVal.toLowerCase().replace(",", ".").trim();

  if (clean === "np" || clean === "n.p." || clean.includes("no point") || clean === "-") {
    return { type: "np", val: 0, catches: 0, effectiveScore: 0 };
  }

  if (clean === "dq" || clean.includes("disq") || clean.includes("regelh")) {
    return { type: "dq", val: 0, catches: 0, effectiveScore: 0 };
  }

  var lowerDisc = (disciplineName || "").toLowerCase();
  var isFastCatch = lowerDisc.includes("fast") || lowerDisc === "fc" || lowerDisc.includes("fast-catch");

  // Erweiterte Erkennung für verschiedenste Catch-/Fänge-Schreibweisen (z.B. 4c, 4 c, 4f, 4 f, 4 catches, 4catches, 4 fänge, 4fänge, 4...)
  var catchMatch = clean.match(/^(\d+)\s*(?:c|f|catches|fänge)?\.*/);
  var catches = 0;
  var hasExplicitCatchKeyword = /c|f|catches|fänge/.test(clean);

  if (catchMatch) {
    var parsedNum = parseInt(catchMatch[1], 10);
    // Wenn ein explizites Schlüsselwort oder eine realistische Fangzahl (0-5 bei Fast Catch) vorliegt
    if (hasExplicitCatchKeyword || parsedNum <= 5) {
      catches = parsedNum;
    }
  }

  // Entfernt Fang-Marker für die anschließende Zeitsuche
  var cleanWithoutCatches = clean.replace(/(\d+)\s*(?:c|f|catches|fänge)?\.*/g, "").trim();
  var parts = cleanWithoutCatches.split(/[\s()]+/);
  var val = 0;
  for (var i = 0; i < parts.length; i++) {
    var p = parseFloat(parts[i]);
    if (!isNaN(p)) {
      val = p;
      break;
    }
  }

  var isZeroCatchText = (clean === "0" || clean === "0c" || clean === "0 c" || clean === "0f" || clean === "0 f" || (catches === 0 && val === 0));

  if (isFastCatch && isZeroCatchText) {
    return { type: "zero_catch", val: 0, catches: 0, effectiveScore: 0 };
  }

  var effectiveScore = val;

  if (isFastCatch) {
    var N = 5;
    var tmax = 60;
    if (catches > 0 && catches < N) {
      effectiveScore = tmax * (N / catches);
    } else if (catches === N || val > 0) {
      var maxAllowed = tmax * (N / (N - 1));
      if (val === 0 && catches === N) {
        effectiveScore = 0;
      } else if (val > maxAllowed) {
        effectiveScore = maxAllowed;
      } else {
        effectiveScore = val;
      }
    } else {
      effectiveScore = 0;
    }
  }

  return { 
    type: "valid", 
    val: val, 
    catches: catches, 
    effectiveScore: effectiveScore 
  };
}

window.ArchiveEvaluator = ArchiveEvaluator;

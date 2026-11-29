/**
 * archiveEvaluator.js
 * Korrigierte Version für Einzel- und Gesamtauswertung mit exakter Spaltenlogik und Standard-Platzierung (Ties überspringen)
 */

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

    // Disziplinen beginnen im CSV/Array strikt ab Spalte 4 (Index 4)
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

    return this.evaluateSingleDisciplineCol(tournament, colIndex, matchedHeaderName);
  },

  /**
   * Hilfsfunktion für Einzeldisziplin
   */
  evaluateSingleDisciplineCol: function(tournament, colIndex, headerName) {
    var scoringType = "points_descending";
    var lowerHeader = headerName.toLowerCase();
    
    if (lowerHeader.includes("fast") || lowerHeader.includes("catch")) {
      scoringType = "fast_catch";
    } else if (lowerHeader.includes("time") || lowerHeader.includes("sek") || lowerHeader.includes("mta")) {
      scoringType = "time_descending";
    } else if (lowerHeader.includes("tapir") || lowerHeader.includes("running")) {
      scoringType = "time_ascending";
    }

    var participants = [];
    var totalParticipantsCount = tournament.rows.length;

    tournament.rows.forEach(function(row) {
      var startNum = (row[0] || "").trim();
      var name = (row[1] || "").trim();
      var rawValue = (row[colIndex] || "").trim();

      if (!name || name === "") return;

      var status = parseStatus(rawValue, scoringType);

      participants.push({
        startNum: startNum,
        name: name,
        rawValue: rawValue,
        status: status.type, // "valid", "np", "dq"
        parsedVal: status.val,
        catches: status.catches,
        effectiveScore: status.effectiveScore
      });
    });

    // Sortierung je nach Disziplinentyp
    participants.sort(function(a, b) {
      if (a.status !== b.status) {
        if (a.status === "valid") return -1;
        if (b.status === "valid") return 1;
        if (a.status === "np" && b.status === "dq") return -1;
        if (a.status === "dq" && b.status === "np") return 1;
      }

      if (a.status === "dq" || a.status === "np") return 0;

      if (scoringType === "fast_catch" || scoringType === "time_ascending") {
        if (a.effectiveScore !== b.effectiveScore) return a.effectiveScore - b.effectiveScore;
        return b.catches - a.catches;
      } else {
        return b.effectiveScore - a.effectiveScore;
      }
    });

    // Platzierungen vergeben: Standard-Competition-Ranking (z.B. 1, 2, 2, 4)
    var rankedParticipants = [];
    var i = 0;
    
    while (i < participants.length) {
      var curr = participants[i];

      // Ungültige Teilnehmer (np, dq) erhalten feste Strafplätze am Ende
      if (curr.status === "np" || curr.status === "dq") {
        var assignedRankVal = (curr.status === "np" ? totalParticipantsCount + 1 : totalParticipantsCount + 2);
        rankedParticipants.push({
          rank: assignedRankVal,
          name: curr.name,
          result: curr.rawValue,
          rankPoints: assignedRankVal
        });
        i++;
        continue;
      }

      // Finde alle Teilnehmer mit demselben Wert (Ties / Gleichstand)
      var tieGroup = [curr];
      var j = i + 1;
      while (j < participants.length) {
        var next = participants[j];
        var isTie = (next.status === "valid" && next.effectiveScore === curr.effectiveScore);
        if (scoringType === "fast_catch") {
          isTie = isTie && (next.catches === curr.catches);
        }
        if (isTie) {
          tieGroup.push(next);
          j++;
        } else {
          break;
        }
      }

      // Der echte, ungemittelte Rang für diese Gruppe ist die aktuelle Position (i + 1)
      var assignedRank = i + 1;

      for (var t = 0; t < tieGroup.length; t++) {
        rankedParticipants.push({
          rank: assignedRank,
          name: tieGroup[t].name,
          result: tieGroup[t].rawValue,
          rankPoints: assignedRank // Rangpunkte für diese Disziplin
        });
      }

      // Springe im Index um die Anzahl der Gleichstands-Teilnehmer weiter (dadurch wird nachfolgender Rang korrekt übersprungen)
      i = j;
    }

    return {
      isOverall: false,
      disciplineKey: headerName,
      rankings: rankedParticipants
    };
  },

  /**
   * Gesamtwertung (Overall) nach gewähltem System ("rank" oder "rss")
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

    var totalParticipantsCount = tournament.rows.length;
    var competitorsMap = {};

    tournament.rows.forEach(function(row) {
      var startNum = (row[0] || "").trim();
      var name = (row[1] || "").trim();
      if (!name || name === "") return;

      competitorsMap[name] = {
        startNum: startNum,
        name: name,
        originalRow: row,
        sumScore: 0,
        disciplineDetails: {}
      };
    });

    var self = this;

    if (systemMode === "rank") {
      // --- 5.1 RANG-BASIERTES WERTUNGSSYSTEM ---
      disciplineHeaders.forEach(function(disc) {
        var discResult = self.evaluateSingleDisciplineCol(tournament, disc.index, disc.name);
        if (discResult.error || !discResult.rankings) return;

        var rankMap = {};
        discResult.rankings.forEach(function(r) {
          rankMap[r.name] = r.rank;
        });

        tournament.rows.forEach(function(row) {
          var name = (row[1] || "").trim();
          if (!name || !competitorsMap[name]) return;

          var rawVal = (row[disc.index] || "").trim();
          var status = parseStatus(rawVal, disc.name);
          var assignedRank = 0;

          if (rankMap[name] !== undefined) {
            assignedRank = rankMap[name];
          } else if (status.type === "np") {
            assignedRank = totalParticipantsCount + 1;
          } else if (status.type === "dq") {
            assignedRank = totalParticipantsCount + 2;
          } else {
            assignedRank = totalParticipantsCount + 1;
          }

          competitorsMap[name].disciplineDetails[disc.name] = assignedRank;
          competitorsMap[name].sumScore += assignedRank;
        });
      });

      var overallList = [];
      for (var name in competitorsMap) {
        if (competitorsMap.hasOwnProperty(name)) {
          overallList.push(competitorsMap[name]);
        }
      }

      overallList.sort(function(a, b) {
        return a.sumScore - b.sumScore;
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
          originalRow: curr.originalRow,
          totalPoints: curr.sumScore,
          disciplineRanksMap: curr.disciplineDetails
        });
      }

      var customHeaders = ["Gesamt-Rang", tournament.headers[0] || "Nr.", tournament.headers[1] || "Name"];
      disciplineHeaders.forEach(function(disc) {
        customHeaders.push(disc.name);
        customHeaders.push("Rang (" + disc.name + ")");
      });
      customHeaders.push("Summe Ränge");

      return {
        isOverall: true,
        systemMode: "rank",
        disciplineKey: "Overall (Rang-basiert)",
        customHeaders: customHeaders,
        disciplineHeaders: disciplineHeaders,
        rankings: finalRankings
      };

    } else {
      // --- 5.2 RELATIVES WERTUNGSSYSTEM (RSS) ---
      disciplineHeaders.forEach(function(disc) {
        var lowerH = disc.name.toLowerCase();
        var isMinBest = lowerH.includes("fast") || lowerH.includes("tapir") || lowerH.includes("running");
        var benchmarkVal = 100;
        if (lowerH.includes("fast")) benchmarkVal = 15;
        if (lowerH.includes("endurance")) benchmarkVal = 50;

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
          } else if (status.type === "valid") {
            var score = status.effectiveScore;
            if (isMinBest) {
              if (score > 0) {
                rssPoints = 500 * Math.log10(1 + 99 * (benchmarkVal / score));
              }
            } else {
              rssPoints = 500 * Math.log10(1 + 99 * (score / benchmarkVal));
            }
          }

          competitorsMap[name].disciplineDetails[disc.name] = Math.round(rssPoints);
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
        return b.sumScore - a.sumScore;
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
          originalRow: currRss.originalRow,
          totalPoints: Math.round(currRss.sumScore * 10) / 10,
          disciplineRanksMap: currRss.disciplineDetails
        });
      }

      var customHeadersRss = ["Gesamt-Rang", tournament.headers[0] || "Nr.", tournament.headers[1] || "Name"];
      disciplineHeaders.forEach(function(disc) {
        customHeadersRss.push(disc.name);
        customHeadersRss.push("RSS (" + disc.name + ")");
      });
      customHeadersRss.push("Gesamt-Punkte");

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
  var isFastCatch = lowerDisc.includes("fast") || lowerDisc.includes("catch");

  var catchMatch = clean.match(/(\d+)\s*c/);
  var catches = catchMatch ? parseInt(catchMatch[1], 10) : 0;

  var parts = clean.split(/[\s()]+/);
  var val = 0;
  for (var i = 0; i < parts.length; i++) {
    var p = parseFloat(parts[i]);
    if (!isNaN(p)) {
      val = p;
      break;
    }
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

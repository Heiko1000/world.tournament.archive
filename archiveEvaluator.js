/**
 * archiveEvaluator.js
 * Korrigierte Version: Rang-basierte Gesamtwertung bildet bei Ties den Mittelwert 
 * und zeigt pro Disziplin: [Ergebnis] | [Platzierung] | [Rang-Punkte].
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
   * Hilfsfunktion für Einzeldisziplin (Standard-Competition-Ranking mit springenden Rängen: 1, 2, 2, 4)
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
        if (a.status === "valid") return 1;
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

    var rankedParticipants = [];
    var i = 0;
    
    while (i < participants.length) {
      var curr = participants[i];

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

      var assignedRank = i + 1;

      for (var t = 0; t < tieGroup.length; t++) {
        rankedParticipants.push({
          rank: assignedRank,
          name: tieGroup[t].name,
          result: tieGroup[t].rawValue,
          rankPoints: assignedRank
        });
      }

      i = j;
    }

    return {
      isOverall: false,
      disciplineKey: headerName,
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
        disciplineDetails: {} // Speichert pro Disziplin: { result, rank, points }
      };
    });

    var self = this;

    if (systemMode === "rank") {
      // --- RANG-BASIERTES WERTUNGSSYSTEM MIT MITTELWERTBILDUNG BEI TIES ---
      disciplineHeaders.forEach(function(disc) {
        var scoringType = "points_descending";
        var lowerHeader = disc.name.toLowerCase();
        if (lowerHeader.includes("fast") || lowerHeader.includes("catch")) {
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

        // Sortierung wie in der Einzeldisziplin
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

        // Berechne Ränge inklusive Mittelwert bei Gleichstand (Ties)
        var i = 0;
        var disciplineMap = {};

        while (i < participants.length) {
          var curr = participants[i];

          if (curr.status === "np" || curr.status === "dq") {
            var penaltyRank = (curr.status === "np" ? totalParticipantsCount + 1 : totalParticipantsCount + 2);
            disciplineMap[curr.name] = { result: curr.rawValue, rank: penaltyRank, points: penaltyRank };
            i++;
            continue;
          }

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

          // Arithmetischer Mittelwert der Plätze für die Tie-Gruppe (z.B. Plätze 2,3,4 -> Mittelwert 3.0)
          var sumRanks = 0;
          for (var t = 0; t < tieGroup.length; t++) {
            sumRanks += (i + 1 + t);
          }
          var avgRank = sumRanks / tieGroup.length;

          for (var t = 0; t < tieGroup.length; t++) {
            disciplineMap[tieGroup[t].name] = {
              result: tieGroup[t].rawValue,
              rank: i + 1, // Die offizielle Platzierung (z.B. Platz 2)
              points: Math.round(avgRank * 100) / 100 // Rangpunkte als Mittelwert (z.B. 3.0)
            };
          }

          i = j;
        }

        // Werte in competitorsMap eintragen und aufsummieren
        tournament.rows.forEach(function(row) {
          var name = (row[1] || "").trim();
          if (!name || !competitorsMap[name]) return;

          var discData = disciplineMap[name] || { result: "-", rank: totalParticipantsCount + 1, points: totalParticipantsCount + 1 };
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
          totalPoints: Math.round(curr.sumScore * 100) / 100,
          disciplineRanksMap: curr.disciplineDetails
        });
      }

      // Spaltenstruktur aufbauen: [Platzierung, Name, Rang-Punkte, Disc1_Ergebnis, Disc1_Platz, Disc1_Punkte, ...]
      var customHeaders = ["Platzierung", tournament.headers[0] || "Nr.", tournament.headers[1] || "Name", "Rang-Punkte"];
      disciplineHeaders.forEach(function(disc) {
        customHeaders.push(disc.name + " (Erg)");
        customHeaders.push(disc.name + " (Pl.)");
        customHeaders.push(disc.name + " (Pkt)");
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
      // --- RELATIVES WERTUNGSSYSTEM (RSS) ---
      // (Bleibt unverändert stabil)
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

          competitorsMap[name].disciplineDetails[disc.name] = { result: rawVal, rank: 0, points: Math.round(rssPoints) };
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

      var customHeadersRss = ["Platzierung", tournament.headers[0] || "Nr.", tournament.headers[1] || "Name", "Gesamt-Punkte"];
      disciplineHeaders.forEach(function(disc) {
        customHeadersRss.push(disc.name);
        customHeadersRss.push("RSS (" + disc.name + ")");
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

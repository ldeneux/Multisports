"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readCalendarPdf } from "@/lib/swimCalendarPdf";

const FFN_USER_AGENT = "Mozilla/5.0 (compatible; SportFamilleApp/1.0)";

// ---- Table officielle des codes d'épreuve (raceid), spec FFNex v1.0.19 ----
// Trois tables séparées par genre : les mêmes codes existent en double
// (Dames/Messieurs/Mixte) pour une même distance/nage, donc il faut garder
// le genre pour ne pas mélanger les classements des filles et des garçons.
const DAMES_RACES = {
  "100": "25 Nage Libre", "1": "50 Nage Libre", "2": "100 Nage Libre", "3": "200 Nage Libre",
  "4": "400 Nage Libre", "5": "800 Nage Libre", "7": "1000 Nage Libre", "6": "1500 Nage Libre",
  "16": "3000 Nage Libre", "15": "5000 Nage Libre",
  "110": "25 Dos", "11": "50 Dos", "12": "100 Dos", "13": "200 Dos",
  "120": "25 Brasse", "21": "50 Brasse", "22": "100 Brasse", "23": "200 Brasse",
  "130": "25 Papillon", "31": "50 Papillon", "32": "100 Papillon", "33": "200 Papillon",
  "40": "100 4 Nages", "41": "200 4 Nages", "42": "400 4 Nages",
  "8": "4x25 Nage Libre", "47": "4x50 Nage Libre", "43": "4x100 Nage Libre", "44": "4x200 Nage Libre",
  "111": "4x50 Dos", "121": "4x50 Brasse", "131": "4x50 Papillon",
  "39": "4x25 4 Nages", "48": "4x50 4 Nages", "46": "4x100 4 Nages", "49": "6x50 Nage Libre",
  "14": "8x100 Nage Libre", "9": "10x50 Nage Libre", "45": "10x100 Nage Libre",
};

const MESSIEURS_RACES = {
  "150": "25 Nage Libre", "51": "50 Nage Libre", "52": "100 Nage Libre", "53": "200 Nage Libre",
  "54": "400 Nage Libre", "55": "800 Nage Libre", "57": "1000 Nage Libre", "56": "1500 Nage Libre",
  "66": "3000 Nage Libre", "65": "5000 Nage Libre",
  "160": "25 Dos", "61": "50 Dos", "62": "100 Dos", "63": "200 Dos",
  "170": "25 Brasse", "71": "50 Brasse", "72": "100 Brasse", "73": "200 Brasse",
  "180": "25 Papillon", "81": "50 Papillon", "82": "100 Papillon", "83": "200 Papillon",
  "90": "100 4 Nages", "91": "200 4 Nages", "92": "400 4 Nages",
  "58": "4x25 Nage Libre", "97": "4x50 Nage Libre", "93": "4x100 Nage Libre", "94": "4x200 Nage Libre",
  "161": "4x50 Dos", "171": "4x50 Brasse", "181": "4x50 Papillon",
  "89": "4x25 4 Nages", "98": "4x50 4 Nages", "96": "4x100 4 Nages", "99": "6x50 Nage Libre",
  "64": "8x100 Nage Libre", "59": "10x50 Nage Libre", "95": "10x100 Nage Libre",
};

const MIXTE_RACES = {
  "200": "25 Nage Libre", "201": "50 Nage Libre", "202": "100 Nage Libre", "203": "200 Nage Libre",
  "204": "400 Nage Libre", "205": "800 Nage Libre", "207": "1000 Nage Libre", "206": "1500 Nage Libre",
  "216": "3000 Nage Libre", "215": "5000 Nage Libre",
  "210": "25 Dos", "211": "50 Dos", "212": "100 Dos", "213": "200 Dos",
  "220": "25 Brasse", "221": "50 Brasse", "222": "100 Brasse", "223": "200 Brasse",
  "230": "25 Papillon", "231": "50 Papillon", "232": "100 Papillon", "233": "200 Papillon",
  "240": "100 4 Nages", "241": "200 4 Nages", "242": "400 4 Nages",
  "86": "4x25 Nage Libre", "87": "4x50 Nage Libre", "88": "4x100 Nage Libre", "34": "4x200 Nage Libre",
  "38": "4x25 4 Nages", "37": "4x50 4 Nages", "36": "4x100 4 Nages", "35": "6x50 Nage Libre",
  "214": "8x100 Nage Libre", "84": "10x50 Nage Libre", "85": "10x100 Nage Libre",
};

function resolveRace(raceId) {
  if (DAMES_RACES[raceId]) return { eventName: DAMES_RACES[raceId], gender: "F" };
  if (MESSIEURS_RACES[raceId]) return { eventName: MESSIEURS_RACES[raceId], gender: "M" };
  if (MIXTE_RACES[raceId]) return { eventName: MIXTE_RACES[raceId], gender: "X" };
  return { eventName: `Épreuve ${raceId}`, gender: null };
}

// Sens inverse : retrouve le raceid d'une épreuve INDIVIDUELLE à partir de
// son nom + genre — nécessaire pour chercher les points d'un 1er relayeur
// dans la table de cotation (indexée par raceid individuel).
function findIndividualRaceId(eventName, gender) {
  const table = gender === "F" ? DAMES_RACES : gender === "M" ? MESSIEURS_RACES : null;
  if (!table) return null;
  for (const [id, name] of Object.entries(table)) {
    if (name === eventName) return id;
  }
  return null;
}

// Table de cotation officielle FFN (temps -> points), importée depuis le
// fichier CSV fourni par la FFN. Utilisée uniquement quand la FFN elle-même
// ne donne pas de points (cas du 1er relayeur, qui n'a pas de points direct
// dans le XML des résultats).
async function lookupPoints(supabase, raceid, timeMs) {
  if (!raceid || timeMs == null) return null;
  // Le barème associe à chaque valeur de points un temps de référence ; plus
  // les points sont élevés, plus le temps est rapide. Le nageur obtient les
  // points du palier qu'il a atteint ou dépassé : on cherche donc, parmi les
  // temps de référence AU MOINS AUSSI LENTS que le sien (>=), le plus rapide
  // d'entre eux (le palier le plus exigeant qu'il a rempli).
  const { data } = await supabase
    .from("swim_points_table")
    .select("points")
    .eq("raceid", raceid)
    .gte("time_ms", timeMs)
    .order("time_ms", { ascending: true })
    .limit(1);
  return data && data[0] ? data[0].points : null;
}

const DQ_LABELS = {
  "1": "Forfait excusé", "2": "Forfait déclaré", "3": "Disqualifié (relais)", "4": "Forfait",
  "6": "Disqualifié", "7": "Faux départ", "8": "Virage incorrect", "9": "Nage incorrecte",
  "10": "Disqualifié", "52": "Temps limite dépassé", "53": "Non courue",
  "54": "Arrivée incorrecte", "55": "Abandon",
};

const STROKE_PATTERNS = [
  { key: "papillon", label: "Papillon" },
  { key: "dos", label: "Dos" },
  { key: "brasse", label: "Brasse" },
  { key: "4 nages", label: "4 Nages" },
  { key: "nage libre", label: "Nage libre" },
];

// "50 Dos" -> { distance_m: 50, stroke: "Dos" } (les épreuves de relais type
// "4x50 Nage Libre" ne sont pas découpées ici, elles sont filtrées avant).
function parseEvent(eventName) {
  const match = eventName.match(/^(\d+)\s*(.+)$/);
  if (!match) return { distance_m: null, stroke: eventName };
  const distance_m = parseInt(match[1], 10);
  const rest = match[2].trim().toLowerCase();
  const found = STROKE_PATTERNS.find((s) => rest.includes(s.key));
  return { distance_m, stroke: found ? found.label : match[2].trim() };
}

// Format officiel FFNex : "m.sscc" (ex. "1.2345" = 1 min 23 s 45), ou
// "hh`h`mm.sscc" si des heures sont présentes (jamais le cas en natation
// course). Spec FFNex §3.1.
function parseSwimtimeAttr(str) {
  if (!str) return null;
  const s = str.trim();
  if (s === "" || s === "0") return null;
  const withHours = s.match(/^(-?\d+)h(\d{2})\.(\d{2})(\d{2})$/);
  if (withHours) {
    const [, h, m, sec, cs] = withHours;
    return (parseInt(h, 10) * 3600 + parseInt(m, 10) * 60 + parseInt(sec, 10)) * 1000 + parseInt(cs, 10) * 10;
  }
  const match = s.match(/^(-?\d+)\.(\d{2})(\d{2})$/);
  if (!match) return null;
  const [, m, sec, cs] = match;
  return (parseInt(m, 10) * 60 + parseInt(sec, 10)) * 1000 + parseInt(cs, 10) * 10;
}

// Supabase-js ne lève pas d'exception sur une erreur de requête : il faut
// vérifier { error } explicitement, sinon un échec passe inaperçu.
function assertNoError(step, error) {
  if (error) throw new Error(`${step} : ${error.message}`);
}

// ---- Config club + synchro -------------------------------------------------
// 1) Liste des compétitions du club/de la saison : page HTML publique
//    (competitions.php), parsée par fenêtre de texte.
// 2) Résultats de chaque compétition départementale : export officiel FFNex
//    (XML), beaucoup plus fiable — nom d'épreuve, ID FFN de chaque nageur,
//    temps exact, tout y est structuré.

export async function syncClubCompetitions(formData) {
  const supabase = createClient();
  const participantSportId = formData.get("participant_sport_id");
  const clubId = (formData.get("ffn_club_id") || "").trim();
  const seasonYear = (formData.get("season_year") || "").trim();

  if (!clubId || !seasonYear) {
    await supabase
      .from("participant_sports")
      .update({
        ffn_club_id: clubId || null,
        last_ffn_sync_at: new Date().toISOString(),
        last_ffn_sync_error: "ID club FFN et saison sont requis.",
        last_ffn_sync_summary: null,
      })
      .eq("id", participantSportId);
    revalidatePath("/natation");
    return;
  }

  await supabase
    .from("participant_sports")
    .update({ ffn_club_id: clubId })
    .eq("id", participantSportId);

  let competitionsFound = 0;
  let competitionsOk = 0;
  let competitionsFailed = [];
  let resultsWritten = 0;
  let relaysWritten = 0;

  try {
    const cheerio = await import("cheerio");

    const listUrl = `https://ffn.extranat.fr/webffn/competitions.php?idact=nat&idrch=str|${encodeURIComponent(clubId)}&idann=${encodeURIComponent(seasonYear)}`;
    const listRes = await fetch(listUrl, {
      headers: { "User-Agent": FFN_USER_AGENT },
      cache: "no-store",
    });
    if (!listRes.ok) throw new Error(`Page compétitions inaccessible (HTTP ${listRes.status}).`);
    const listHtml = await listRes.text();

    const linkPattern = /<a[^>]*href="[^"]*resultats\.php\?idact=nat&idcpt=(\d+)"[^>]*>([^<]+)<\/a>/g;
    const competitionsMap = {};
    let match;
    while ((match = linkPattern.exec(listHtml)) !== null) {
      const idcpt = match[1];
      const name = match[2].trim();
      const before = listHtml.slice(Math.max(0, match.index - 900), match.index);
      if (!/D[ée]partemental/.test(before)) continue;
      competitionsMap[idcpt] = { idcpt, name };
    }

    const competitions = Object.values(competitionsMap);
    competitionsFound = competitions.length;

    if (competitions.length === 0) {
      throw new Error(
        "Aucune compétition départementale trouvée pour cet ID club / cette saison — vérifie les deux valeurs."
      );
    }

    for (const comp of competitions) {
      const xmlUrl = `https://ffn.extranat.fr/webffn/resultats_ffnex.php?idcpt=${comp.idcpt}`;
      const xmlRes = await fetch(xmlUrl, {
        headers: { "User-Agent": FFN_USER_AGENT, Accept: "application/xml,text/xml" },
        cache: "no-store",
      });
      if (!xmlRes.ok) {
        competitionsFailed.push(`${comp.name} (HTTP ${xmlRes.status})`);
        continue; // une compétition en erreur ne bloque pas les autres
      }

      const xml = await xmlRes.text();

      if (!xml.includes("<MEET")) {
        competitionsFailed.push(`${comp.name} (réponse inattendue — pas de XML)`);
        continue;
      }

      const $ = cheerio.load(xml, { xmlMode: true });

      const meetEl = $("MEET").first();
      if (meetEl.length === 0) {
        competitionsFailed.push(`${comp.name} (balise MEET introuvable)`);
        continue;
      }

      competitionsOk += 1;

      const poolLength = parseInt($("POOL").attr("size") || "25", 10);
      const meetName = meetEl.attr("name") || comp.name;
      const meetCity = meetEl.attr("city") || null;
      const meetDate = meetEl.attr("startdate") || null;

      const { data: compRow, error: compError } = await supabase
        .from("swim_competitions")
        .upsert(
          {
            ffn_competition_id: comp.idcpt,
            name: meetName,
            city: meetCity,
            level: "Départemental",
            pool_length: poolLength,
            competition_date: meetDate,
            season_year: Number(seasonYear),
            synced_at: new Date().toISOString(),
          },
          { onConflict: "ffn_competition_id" }
        )
        .select()
        .single();
      if (compError) throw new Error(`Écriture compétition impossible (${compError.message}).`);

      const clubsById = {};
      $("CLUB").each((_, el) => {
        const $el = $(el);
        clubsById[$el.attr("id")] = $el.attr("name");
      });

      const swimmersById = {};
      $("SWIMMER").each((_, el) => {
        const $el = $(el);
        const id = $el.attr("id");
        const birthdate = $el.attr("birthdate");
        swimmersById[id] = {
          ffn_swimmer_id: id,
          full_name: `${$el.attr("firstname") || ""} ${$el.attr("lastname") || ""}`.trim(),
          club: clubsById[$el.attr("clubid")] || null,
          ffn_club_id: $el.attr("clubid") || null,
          birth_year: birthdate ? parseInt(birthdate.slice(0, 4), 10) : null,
          gender: $el.attr("gender") === "M" || $el.attr("gender") === "F" ? $el.attr("gender") : null,
        };
      });

      const resultRows = [];
      const relayTeamRows = [];
      const pendingLeadoffs = [];
      $("RESULT").each((_, el) => {
        const $el = $(el);
        const solo = $el.children("SOLO").first();

        if (solo.length > 0) {
          const swimmerId = solo.attr("swimmerid");
          if (!swimmerId || !swimmersById[swimmerId]) return;

          const raceId = $el.attr("raceid");
          const { eventName, gender } = resolveRace(raceId);
          const disqId = $el.attr("disqualificationid");
          const time_ms = parseSwimtimeAttr($el.attr("swimtime"));
          const pointsAttr = $el.attr("points");

          resultRows.push({
            ffnResultId: $el.attr("id"),
            swimmerId,
            eventName,
            gender,
            time_ms,
            time_label: time_ms === null ? (DQ_LABELS[disqId] || (disqId ? "Disqualifié" : null)) : null,
            place: $el.attr("place") && $el.attr("place") !== "999" ? $el.attr("place") : null,
            points: pointsAttr ? parseInt(pointsAttr, 10) : null,
          });
          return;
        }

        // Relais : on capture l'équipe complète (pour le classement affiché
        // au clic sur l'étoile) ET, pour le 1er relayeur, sa performance
        // individuelle équivalente (départ plongé, comme une épreuve
        // classique — exactement ce que fait le site FFN : une finale
        // 4x50 Nage Libre donne un 50 Nage Libre individuel au 1er
        // relayeur). Les autres relayeurs (prise de relais, pas de départ
        // plongé) ne comptent pas comme performance individuelle.
        const relay = $el.children("RELAY").first();
        if (relay.length === 0) return;

        const positions = relay
          .find("RELAYPOSITION")
          .toArray()
          .map((p) => ({
            number: parseInt($(p).attr("number"), 10),
            swimmerId: $(p).attr("swimmerid"),
          }))
          .filter((p) => p.swimmerId && swimmersById[p.swimmerId]);

        const splitEls = $el
          .children("SPLITS")
          .find("SPLIT")
          .toArray()
          .map((sp) => ({
            distance: parseInt($(sp).attr("distance"), 10),
            cumulativeMs: parseSwimtimeAttr($(sp).attr("swimtime")),
          }))
          .sort((a, b) => a.distance - b.distance);

        // Un relais sans temps intermédiaires (cas de certaines compétitions, ex. relais mixte en séries) doit quand même
        // être importé : on garde l'équipe, le temps d'équipe, les points et les relayeurs, avec des temps de relais vides.
        // Avant, l'absence de temps intermédiaires faisait ignorer tout le relais.
        if (positions.length === 0) return;

        const raceId = $el.attr("raceid");
        const relayInfo = resolveRace(raceId);
        const isMedley = /4 Nages/.test(relayInfo.eventName);
        // Ordre officiel d'un relais 4 Nages : Dos, Brasse, Papillon, Nage
        // Libre — le 1er relayeur nage donc le Dos. Un relais Nage Libre
        // est nagé en Nage Libre par tout le monde.
        const leadoffStroke = isMedley ? "Dos" : "Nage Libre";

        // Les temps intermédiaires peuvent être donnés tous les 25 m (ou 50 m) : on ne
        // peut donc pas lire le split n°N comme « fin du relayeur N ». On retrouve
        // plutôt le cumul à la distance exacte (relayeur N = N x distance du relayeur),
        // avec le temps d'équipe pour le dernier relayeur si son split est absent.
        const shape = relayInfo.eventName.match(/^(\d+)x(\d+)/);
        const nbLegs = shape ? parseInt(shape[1], 10) : null;
        const legDistance = shape ? parseInt(shape[2], 10) : null;
        const teamTimeMs = parseSwimtimeAttr($el.attr("swimtime"));
        const hasLegSplits = !!legDistance && splitEls.some((sp) => sp.distance % legDistance === 0);
        const cumulativeAt = (position) => {
          if (hasLegSplits) {
            const exact = splitEls.find((sp) => sp.distance === position * legDistance);
            if (exact?.cumulativeMs != null) return exact.cumulativeMs;
            if (nbLegs && position === nbLegs && teamTimeMs != null) return teamTimeMs;
            return null;
          }
          // Repli (ancien comportement) : un split par relayeur, dans l'ordre.
          return nbLegs && splitEls.length === nbLegs ? splitEls[position - 1]?.cumulativeMs ?? null : null;
        };

        const legs = positions.map((p) => {
          const cumulativeMs = cumulativeAt(p.number);
          const prevMs = p.number === 1 ? 0 : cumulativeAt(p.number - 1);
          const legTimeMs = cumulativeMs != null && prevMs != null ? cumulativeMs - prevMs : null;
          return {
            position: p.number,
            swimmerId: p.swimmerId,
            legTimeMs,
            cumulativeMs,
          };
        });

        relayTeamRows.push({
          ffnResultId: $el.attr("id"),
          eventName: relayInfo.eventName,
          gender: relayInfo.gender,
          clubId: $el.attr("clubid"),
          teamTimeMs: parseSwimtimeAttr($el.attr("swimtime")),
          place: $el.attr("place") && $el.attr("place") !== "999" ? $el.attr("place") : null,
          points: $el.attr("points") ? parseInt($el.attr("points"), 10) : null,
          legs,
        });

        const leadoff = legs.find((l) => l.position === 1);
        if (leadoff && legDistance && leadoff.legTimeMs != null) {
          pendingLeadoffs.push({
            ffnResultId: `${$el.attr("id")}-relais1`,
            swimmerId: leadoff.swimmerId,
            eventName: `${legDistance} ${leadoffStroke}`,
            gender: swimmersById[leadoff.swimmerId].gender,
            time_ms: leadoff.legTimeMs,
            relayFfnResultId: $el.attr("id"),
          });
        }
      });

      // La FFN calcule les points d'un 1er relayeur via sa table de cotation
      // officielle (pas de points direct dans le XML des résultats) — on la
      // consulte ici, après le parsing synchrone ci-dessus.
      for (const p of pendingLeadoffs) {
        const individualRaceId = findIndividualRaceId(p.eventName, p.gender);
        const points = await lookupPoints(supabase, individualRaceId, p.time_ms);
        resultRows.push({
          ffnResultId: p.ffnResultId,
          swimmerId: p.swimmerId,
          eventName: p.eventName,
          gender: p.gender,
          time_ms: p.time_ms,
          time_label: null,
          place: null,
          points,
          relayFfnResultId: p.relayFfnResultId,
        });
      }

      // Écritures en LOT plutôt qu'une par une : avec ~100-150 résultats par
      // compétition, faire un aller-retour base de données par ligne prenait
      // largement plus de temps que la limite d'exécution d'une fonction
      // serveur Vercel, et le bouton restait grisé indéfiniment sans jamais
      // aboutir.
      const swimmerPayload = Object.values(swimmersById);
      let swimmerUuidByFfnId = {};
      if (swimmerPayload.length > 0) {
        const { data: upsertedSwimmers, error: swimmersError } = await supabase
          .from("swimmers")
          .upsert(swimmerPayload, { onConflict: "ffn_swimmer_id" })
          .select();
        if (swimmersError) throw new Error(`Écriture nageurs impossible (${swimmersError.message}).`);
        (upsertedSwimmers ?? []).forEach((s) => {
          swimmerUuidByFfnId[s.ffn_swimmer_id] = s.id;
        });
      }

      const resultPayload = resultRows
        .map((row) => {
          const swimmerUuid = swimmerUuidByFfnId[row.swimmerId];
          if (!swimmerUuid) return null;
          const { distance_m, stroke } = parseEvent(row.eventName);
          return {
            competition_id: compRow.id,
            swimmer_id: swimmerUuid,
            ffn_result_id: row.ffnResultId,
            event_name: row.eventName,
            gender: row.gender,
            stroke,
            distance_m,
            pool_length: poolLength,
            rank: row.place,
            time_ms: row.time_ms,
            time_label: row.time_label,
            points: row.points,
            relay_ffn_result_id: row.relayFfnResultId ?? null,
          };
        })
        .filter(Boolean);

      if (resultPayload.length > 0) {
        const { error: resultsError } = await supabase
          .from("swim_results")
          .upsert(resultPayload, { onConflict: "competition_id,ffn_result_id" });
        if (resultsError) {
          throw new Error(
            `Écriture résultats impossible (${resultsError.message}). As-tu bien joué le script 9-natation-ffnex.sql ?`
          );
        }
        resultsWritten += resultPayload.length;
      }

      // Équipes de relais (classement complet, tous clubs) + leurs relayeurs.
      // Une erreur ici ne doit ni bloquer les autres compétitions ni passer
      // inaperçue : elle est remontée dans le résumé de synchro.
      if (relayTeamRows.length > 0) {
        try {
          // Dédoublonnage : un même relais ne doit apparaître qu'une fois dans le lot
          // (sinon Postgres refuse tout l'upsert).
          const teamsByFfnId = new Map();
          relayTeamRows.forEach((t) => teamsByFfnId.set(t.ffnResultId, t));
          const uniqueTeams = [...teamsByFfnId.values()];

          const teamPayload = uniqueTeams.map((t) => ({
            competition_id: compRow.id,
            ffn_result_id: t.ffnResultId,
            event_name: t.eventName,
            gender: t.gender,
            club: clubsById[t.clubId] || null,
            ffn_club_id: t.clubId || null,
            team_time_ms: t.teamTimeMs,
            place: t.place,
            points: t.points,
          }));

          const { data: upsertedTeams, error: teamsError } = await supabase
            .from("swim_relay_teams")
            .upsert(teamPayload, { onConflict: "competition_id,ffn_result_id" })
            .select();
          if (teamsError) throw new Error(`équipes de relais : ${teamsError.message}`);
          relaysWritten += teamPayload.length;

          const teamUuidByFfnId = {};
          (upsertedTeams ?? []).forEach((t) => {
            teamUuidByFfnId[t.ffn_result_id] = t.id;
          });

          const legsByKey = new Map();
          uniqueTeams.forEach((t) => {
            const teamUuid = teamUuidByFfnId[t.ffnResultId];
            if (!teamUuid) return;
            t.legs.forEach((leg) => {
              const swimmerUuid = swimmerUuidByFfnId[leg.swimmerId];
              if (!swimmerUuid) return;
              legsByKey.set(`${teamUuid}-${leg.position}`, {
                relay_team_id: teamUuid,
                position: leg.position,
                swimmer_id: swimmerUuid,
                leg_time_ms: leg.legTimeMs,
                cumulative_time_ms: leg.cumulativeMs,
              });
            });
          });
          const legPayload = [...legsByKey.values()];

          if (legPayload.length > 0) {
            const { error: legsError } = await supabase
              .from("swim_relay_legs")
              .upsert(legPayload, { onConflict: "relay_team_id,position" });
            if (legsError) throw new Error(`relayeurs : ${legsError.message}`);
          }
        } catch (relayErr) {
          competitionsFailed.push(`${comp.name} (${String(relayErr?.message || relayErr)})`);
        }
      }
    }

    const { data: allPs } = await supabase
      .from("participant_sports")
      .select("participant_id, ffn_swimmer_id")
      .not("ffn_swimmer_id", "is", null);

    for (const ps of allPs ?? []) {
      await supabase
        .from("swimmers")
        .update({ participant_id: ps.participant_id })
        .eq("ffn_swimmer_id", ps.ffn_swimmer_id);
    }

    const summary =
      `${competitionsFound} compétition(s) trouvée(s), ${competitionsOk} lue(s), ${resultsWritten} résultat(s), ${relaysWritten} équipe(s) de relais.` +
      (competitionsFailed.length > 0
        ? ` Échecs : ${competitionsFailed.slice(0, 5).join(" · ")}${competitionsFailed.length > 5 ? "…" : ""}`
        : "");

    await supabase
      .from("participant_sports")
      .update({
        last_ffn_sync_at: new Date().toISOString(),
        last_ffn_sync_error: null,
        last_ffn_sync_summary: summary.slice(0, 500),
      })
      .eq("id", participantSportId);
  } catch (err) {
    await supabase
      .from("participant_sports")
      .update({
        last_ffn_sync_at: new Date().toISOString(),
        last_ffn_sync_error: String(err?.message || err).slice(0, 300),
      })
      .eq("id", participantSportId);
  }

  revalidatePath("/natation");
}

// ---- Nageurs : lien vers un participant + flag "à suivre" -----------------

export async function linkSwimmerToParticipant(formData) {
  const supabase = createClient();
  const swimmerId = formData.get("swimmer_id");
  const participantId = formData.get("participant_id") || null;

  const { error } = await supabase
    .from("swimmers")
    .update({ participant_id: participantId })
    .eq("id", swimmerId);
  assertNoError("Association au participant", error);

  revalidatePath("/natation");
}

export async function toggleSwimmerFlag(formData) {
  const supabase = createClient();
  const swimmerId = formData.get("swimmer_id");
  const currentlyFlagged = formData.get("currently_flagged") === "true";

  const { error } = await supabase
    .from("swimmers")
    .update({ is_flagged: !currentlyFlagged })
    .eq("id", swimmerId);
  assertNoError("Mise à jour du flag", error);

  revalidatePath("/natation");
}

// ---- Calendrier de compétitions saisi à la main ---------------------------
// Complète la synchro FFN (qui ne récupère que les compétitions déjà
// disputées) : permet de préparer/afficher la saison à venir à la main.

function plannedCompetitionPayload(formData) {
  const poolLength = formData.get("pool_length");
  return {
    start_date: formData.get("start_date") || null,
    start_time: (formData.get("start_time") || "").trim() || null,
    nb_days: formData.get("nb_days") ? Number(formData.get("nb_days")) : 1,
    location: (formData.get("location") || "").trim() || null,
    comment: (formData.get("comment") || "").trim() || null,
    pool_length: poolLength ? Number(poolLength) : null,
    title: (formData.get("title") || "").trim() || null,
    categories: (formData.get("categories") || "").trim() || null,
    ffn_link: (formData.get("ffn_link") || "").trim() || null,
  };
}

export async function addPlannedCompetition(formData) {
  const supabase = createClient();
  const startDate = formData.get("start_date");
  if (!startDate) return;

  const { error } = await supabase.from("swim_planned_competitions").insert({
    participant_sport_id: formData.get("participant_sport_id"),
    ...plannedCompetitionPayload(formData),
  });
  assertNoError("Ajout de la compétition planifiée", error);

  revalidatePath("/natation");
}

export async function updatePlannedCompetition(formData) {
  const supabase = createClient();
  const startDate = formData.get("start_date");
  if (!startDate) return;

  const { error } = await supabase
    .from("swim_planned_competitions")
    .update(plannedCompetitionPayload(formData))
    .eq("id", formData.get("planned_competition_id"));
  assertNoError("Mise à jour de la compétition planifiée", error);

  revalidatePath("/natation");
}

export async function deletePlannedCompetition(formData) {
  const supabase = createClient();
  await supabase
    .from("swim_planned_competitions")
    .delete()
    .eq("id", formData.get("planned_competition_id"));

  revalidatePath("/natation");
}

// ---- Import d'un calendrier de compétitions au format PDF -------------------
// Lit le PDF d'un comité/d'une ligue (tableau Intitulé | Bassin | Lieux | Dates | Organisation | Modalités),
// renvoie les compétitions avec les champs de swim_planned_competitions, puis importe celles qui sont cochées.

const MAX_PDF_BYTES = 12 * 1024 * 1024;

function checkPdfUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? "").trim());
  } catch {
    throw new Error("Adresse invalide : colle le lien complet du PDF (https://...).");
  }
  const h = url.hostname.toLowerCase();
  const prive =
    h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.includes(":");
  if (url.protocol !== "https:" || prive) throw new Error("Seuls les liens https:// vers un site public sont acceptés.");
  return url;
}

async function downloadPdf(raw) {
  let url = checkPdfUrl(raw);
  for (let essai = 0; essai < 5; essai++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    let res;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Multisports/1.0)", Accept: "application/pdf,*/*" },
      });
    } catch {
      throw new Error("Impossible de télécharger ce lien (site injoignable ou trop lent).");
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = checkPdfUrl(new URL(res.headers.get("location"), url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`Le site a répondu ${res.status} : vérifie le lien.`);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_PDF_BYTES) throw new Error("Ce PDF est trop volumineux (12 Mo maximum).");
    if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("Ce lien ne pointe pas vers un fichier PDF.");
    return buffer;
  }
  throw new Error("Trop de redirections pour ce lien.");
}

const normTitle = (s) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bclub\b/g, "").replace(/[^a-z0-9]+/g, "");

// Renvoie { ok, rows, excluded } ou { ok:false, error } : pas d'exception, pour afficher le message tel quel.
export async function readPlannedCalendarPdf(url, participantSportId) {
  try {
    const buffer = await downloadPdf(url);
    const { rows, excluded, seasonStart } = await readCalendarPdf(buffer);
    if (rows.length === 0) {
      return { ok: false, error: "Aucune compétition reconnue : ce PDF n'a pas le tableau Intitulé / Bassin / Lieux / Dates." };
    }
    const supabase = createClient();
    const { data: existing } = await supabase
      .from("swim_planned_competitions")
      .select("start_date, title")
      .eq("participant_sport_id", participantSportId);
    for (const r of rows) {
      const n = normTitle(r.title);
      r.duplicate = (existing ?? []).some((e) => {
        const m = normTitle(e.title);
        return e.start_date === r.start_date && m && n && (m === n || m.includes(n) || n.includes(m));
      });
    }
    return { ok: true, rows, excluded, seasonStart };
  } catch (e) {
    return { ok: false, error: e?.message || "Lecture du PDF impossible." };
  }
}

export async function importPlannedCompetitions(participantSportId, rows) {
  try {
    if (!participantSportId) return { ok: false, error: "Nageuse inconnue." };
    const list = Array.isArray(rows) ? rows.slice(0, 300) : [];
    const records = [];
    for (const r of list) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r?.start_date ?? "")) continue;
      const nb = Number(r.nb_days);
      const pool = Number(r.pool_length);
      const link = String(r.ffn_link ?? "").trim();
      records.push({
        participant_sport_id: participantSportId,
        start_date: r.start_date,
        start_time: /^\d{2}:\d{2}$/.test(r.start_time ?? "") ? r.start_time : null,
        nb_days: Number.isInteger(nb) && nb >= 1 && nb <= 31 ? nb : 1,
        title: String(r.title ?? "").trim().slice(0, 200) || null,
        location: String(r.location ?? "").trim().slice(0, 120) || null,
        comment: String(r.comment ?? "").trim().slice(0, 500) || null,
        pool_length: pool === 25 || pool === 50 ? pool : null,
        categories: String(r.categories ?? "").trim().slice(0, 120) || null,
        ffn_link: /^https?:\/\//i.test(link) ? link.slice(0, 500) : null,
      });
    }
    if (records.length === 0) return { ok: false, error: "Aucune compétition valide à importer (date manquante ?)." };
    const supabase = createClient();
    const { error } = await supabase.from("swim_planned_competitions").insert(records);
    if (error) return { ok: false, error: `Ajout impossible : ${error.message}` };
    revalidatePath("/natation");
    return { ok: true, count: records.length };
  } catch (e) {
    return { ok: false, error: e?.message || "Import impossible." };
  }
}

// ---- Médailles ------------------------------------------------------------
// La nageuse suivie peut se voir attribuer une médaille (or, argent, bronze) pour une course : sur son résultat
// individuel (swim_results.medal) ou, pour un relais, sur l'équipe (swim_relay_teams.medal). La synchro FFN
// n'écrit jamais cette colonne : une médaille attribuée n'est donc pas effacée par une nouvelle synchro.
// Renvoie { ok, error } plutôt que de lever une erreur, pour que le menu affiche le message.
export async function setRaceMedal(kind, id, medal) {
  if (!["result", "relay"].includes(kind) || !id) return { ok: false, error: "Course inconnue." };
  if (medal !== null && !["gold", "silver", "bronze"].includes(medal)) return { ok: false, error: "Médaille inconnue." };

  const supabase = createClient();
  const table = kind === "relay" ? "swim_relay_teams" : "swim_results";
  const { error } = await supabase.from(table).update({ medal }).eq("id", id);
  if (error) {
    return {
      ok: false,
      error: /medal/i.test(error.message)
        ? "La colonne « medal » n'existe pas encore : exécutez supabase/10-swim-medals.sql dans Supabase."
        : error.message,
    };
  }
  revalidatePath("/natation");
  return { ok: true };
}
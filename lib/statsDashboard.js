// Données et calculs du tableau de bord « Statistiques » (onglet Équipe /
// Individuel / Classement). Module partagé : appelé côté serveur (buildDashboardData,
// qui aplatit les lignes Supabase en un petit JSON) et côté navigateur (helpers).
// Aucune dépendance serveur ici.

// Jeu de statistiques d'une joueuse sur un match (ou un quart-temps) :
// pts, tirs 2/3 pts réussis-tentés, lancers francs (fm/fa), rebonds off/déf,
// passes, interceptions, balles perdues, contres, contres subis, fautes
// commises / subies, secondes jouées.
export const ZERO = {
  pts: 0, p2m: 0, p2a: 0, p3m: 0, p3a: 0, fm: 0, fa: 0, ro: 0, rd: 0,
  as: 0, st: 0, to: 0, bl: 0, ba: 0, f: 0, fd: 0, sec: 0,
};

const n = (v) => Number(v) || 0;

function secondsFromMinutes(v) {
  const m = /^(\d{1,3}):([0-5]\d)$/.exec(String(v ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

// Ligne basketball_match_stats (total du match)
function fromTotals(r) {
  return {
    pts: n(r.two_made) * 2 + n(r.three_made) * 3 + n(r.ft_made),
    p2m: n(r.two_made), p2a: n(r.two_att), p3m: n(r.three_made), p3a: n(r.three_att),
    fm: n(r.ft_made), fa: n(r.ft_att), ro: n(r.reb_off), rd: n(r.reb_def),
    as: n(r.assists), st: n(r.steals), to: n(r.turnovers), bl: n(r.blocks), ba: n(r.blocks_against),
    f: n(r.fouls), fd: n(r.fouls_drawn), sec: secondsFromMinutes(r.minutes_played),
  };
}

// Ligne basketball_match_period_stats (un quart-temps)
function fromPeriod(r) {
  return {
    pts: n(r.pts2_made) * 2 + n(r.pts3_made) * 3 + n(r.ft_made),
    p2m: n(r.pts2_made), p2a: n(r.pts2_att), p3m: n(r.pts3_made), p3a: n(r.pts3_att),
    fm: n(r.ft_made), fa: n(r.ft_att), ro: n(r.reb_off), rd: n(r.reb_def),
    as: n(r.assists), st: n(r.steals), to: n(r.turnovers), bl: n(r.blocks), ba: n(r.blocks_against),
    f: n(r.fouls), fd: n(r.fouls_drawn), sec: n(r.playing_time_seconds),
  };
}

export function sumOf(list) {
  const acc = { ...ZERO };
  for (const s of list) for (const k of Object.keys(ZERO)) acc[k] += s[k] ?? 0;
  return acc;
}

// Évaluation (identique à TeamStats) :
// (points + rebonds + passes + interceptions + contres + fautes subies)
// − (tirs et LF manqués + balles perdues + fautes commises + contres subis)
export function evalOf(s) {
  const missed = s.p2a - s.p2m + (s.p3a - s.p3m) + (s.fa - s.fm);
  return s.pts + s.ro + s.rd + s.as + s.st + s.bl + s.fd - (missed + s.to + s.f + s.ba);
}

// ---------------------------------------------------------------------------
// Niveau de l'adversaire
// Une équipe « milieu de Division 1 » est supposée plus forte que « haut de
// Division 2 » : on place chaque adversaire sur une échelle unique qui combine
//   1) le niveau de la compétition (Nationale > Régionale > Départementale,
//      puis Division 1 > Division 2 > Division 3...), lu dans le nom de la phase ;
//   2) son rang dans la poule (1er = 100, dernier = 0).
// Score = rang en % (0..100) − DIVISION_STEP × (niveau de la compétition).
// Avec un pas de 60 : milieu de D1 = 50, haut de D2 = 40, bas de D1 = 0.
// À régler ici si l'écart entre divisions te paraît trop fort ou trop faible.
export const DIVISION_STEP = 60;
// Écart (en points d'échelle) à partir duquel un adversaire est « plus fort » ou « plus faible » que nous.
export const LEVEL_BAND = 15;

// « Départementale féminine U15 - Division 2 - Phase 2 » → { ordinal: 21, label: "Dép. D2" }
// Plus l'ordinal est petit, plus la compétition est relevée. Coupes, tournois,
// amicaux ou noms inconnus → null (niveau non comparable).
export function competitionLevel(name) {
  const s = String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (!s || /coupe|trophee|challenge|amical|tournoi/.test(s)) return null;
  let base;
  let tier;
  if (/pre[- ]?national/.test(s)) { base = 5; tier = "Prénat."; }
  else if (/national|elite|championnat de france/.test(s)) { base = 0; tier = "Nat."; }
  else if (/pre[- ]?regional/.test(s)) { base = 15; tier = "Prérég."; }
  else if (/regional/.test(s)) { base = 10; tier = "Rég."; }
  else if (/departemental/.test(s)) { base = 20; tier = "Dép."; }
  else return null;
  const m = /division\s*(\d+)/.exec(s);
  const div = m ? Number(m[1]) : 1; // pas de numéro = division 1
  return { ordinal: base + div - 1, label: `${tier} D${div}` };
}

const levelScore = (level, rank, size) =>
  (size > 1 ? ((size - rank) / (size - 1)) * 100 : 50) - level.ordinal * DIVISION_STEP;

// Ajoute à chaque match l'écart de niveau (gap) et sa catégorie (cat) :
// « up » adversaire plus fort que nous, « even » proche, « down » plus faible.
// La référence est notre propre niveau moyen sur la période (nos rangs de poule).
export function withOpponentLevels(matches) {
  const us = matches.filter((m) => m.lv).map((m) => m.lv.us);
  const ref = us.length ? us.reduce((a, b) => a + b, 0) / us.length : null;
  return matches.map((m) => {
    if (!m.lv || ref == null) return { ...m, gap: null, cat: null };
    const gap = Math.round(m.lv.s - ref);
    return { ...m, gap, cat: gap > LEVEL_BAND ? "up" : gap < -LEVEL_BAND ? "down" : "even" };
  });
}

const dayMonth = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" })
    : "";

// Données compactes envoyées au composant client.
export function buildDashboardData({ playedMatches, players, statsRows, periodRows, phases = [], classements = [] }) {
  const phaseById = new Map(phases.map((p) => [p.id, p]));
  const classByPhase = new Map();
  for (const c of classements) {
    if (!classByPhase.has(c.phase_id)) classByPhase.set(c.phase_id, []);
    classByPhase.get(c.phase_id).push(c);
  }
  const matches = [...playedMatches]
    .sort((a, b) => String(a.match_date ?? "").localeCompare(String(b.match_date ?? "")))
    .map((m) => {
      const usHome = m.us_is_team1 === true;
      const opp = (usHome ? m.team2_name : m.team1_name) || "Adversaire";
      const quarters = (m.match_report?.quarters ?? [])
        .map((q) => (q && (q.us != null || q.them != null) ? { us: n(q.us), them: n(q.them) } : null))
        .filter(Boolean);
      // Niveau de l'adversaire : nécessite le niveau de la compétition (nom de la
      // phase) et le classement de la poule (rang de l'adversaire et le nôtre).
      let lv = null;
      const phase = phaseById.get(m.phase_id);
      const level = competitionLevel(phase?.competition_name);
      const table = classByPhase.get(m.phase_id) ?? [];
      if (level && table.length > 1 && phase?.ffbb_engagement_id) {
        const oppEng = String((usHome ? m.team2_engagement_id : m.team1_engagement_id) ?? "");
        const oppRow = table.find((c) => String(c.engagement_id) === oppEng);
        const usRow = table.find((c) => String(c.engagement_id) === String(phase.ffbb_engagement_id));
        if (oppRow?.position && usRow?.position) {
          lv = {
            label: level.label,
            rank: oppRow.position,
            size: table.length,
            s: levelScore(level, oppRow.position, table.length),
            us: levelScore(level, usRow.position, table.length),
          };
        }
      }
      return {
        id: m.id,
        date: m.match_date ?? null,
        lv,
        label: `${dayMonth(m.match_date)} ${opp.length > 16 ? opp.slice(0, 15) + "…" : opp}`.trim(),
        short: dayMonth(m.match_date),
        opp,
        home: usHome,
        us: n(usHome ? m.team1_score : m.team2_score),
        them: n(usHome ? m.team2_score : m.team1_score),
        q: quarters,
      };
    });

  const periodsByKey = new Map();
  for (const r of periodRows ?? []) {
    const key = `${r.match_id}|${r.player_id}`;
    if (!periodsByKey.has(key)) periodsByKey.set(key, {});
    periodsByKey.get(key)[r.period] = fromPeriod(r);
  }
  const matchIds = new Set(matches.map((m) => m.id));
  const rows = (statsRows ?? [])
    .filter((r) => matchIds.has(r.match_id))
    .map((r) => ({
      m: r.match_id,
      p: r.player_id,
      t: fromTotals(r),
      q: periodsByKey.get(`${r.match_id}|${r.player_id}`) ?? null,
    }));

  return {
    matches,
    players: (players ?? []).map((p) => ({ id: p.id, name: p.name, self: !!p.is_self })),
    rows,
  };
}

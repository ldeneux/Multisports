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

const dayMonth = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" })
    : "";

// Données compactes envoyées au composant client.
export function buildDashboardData({ playedMatches, players, statsRows, periodRows }) {
  const matches = [...playedMatches]
    .sort((a, b) => String(a.match_date ?? "").localeCompare(String(b.match_date ?? "")))
    .map((m) => {
      const usHome = m.us_is_team1 === true;
      const opp = (usHome ? m.team2_name : m.team1_name) || "Adversaire";
      const quarters = (m.match_report?.quarters ?? [])
        .map((q) => (q && (q.us != null || q.them != null) ? { us: n(q.us), them: n(q.them) } : null))
        .filter(Boolean);
      return {
        id: m.id,
        date: m.match_date ?? null,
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

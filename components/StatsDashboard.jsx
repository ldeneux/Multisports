"use client";

import { useMemo, useState } from "react";
import { StackedBars, Lines, Donut, Radar } from "@/components/StatsCharts";
import { evalOf, sumOf, withOpponentLevels } from "@/lib/statsDashboard";

// Tableau de bord « Statistiques » : onglets Équipe / Individuel / Classement.
// Tout est calculé ici à partir d'un petit JSON (voir lib/statsDashboard.js) ;
// les graphiques sont de simples SVG, sans bibliothèque.
// Ton volontairement positif : on met en avant les atouts de chacune, on se
// compare à soi-même (sa moyenne, ses matchs précédents) et à la moyenne de
// l'équipe, jamais en rouge ni en « alerte ».

const C = { blue: "#2E86DE", teal: "#16C79A", amber: "#F5A623", coral: "#F2706B", ink: "#16213A", mut: "#6B7488", grid: "#E5E9F0", soft: "#F3F5F9" };

const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
const signed = (v) => `${v > 0 ? "+" : ""}${f1(v)}`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const pct = (a, b) => (b > 0 ? Math.round((a * 100) / b) : null);
const rebs = (s) => s.ro + s.rd;
const positives = (s) => s.pts + rebs(s) + s.as + s.st + s.bl;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// ---------------------------------------------------------------- briques UI
function Card({ title, sub, action, children, className = "" }) {
  return (
    <div className={`rounded-card bg-white p-4 shadow-sm ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-navy">{title}</p>
          {sub && <p className="mb-2 mt-0.5 text-xs text-ink/50">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
const Empty = ({ children }) => <p className="py-4 text-center text-xs text-ink/40">{children}</p>;

function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-full bg-white p-1 shadow-sm">
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold sm:text-sm ${
            value === k ? "bg-navy text-white" : "text-ink/60 hover:bg-sand"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const selectCls = "rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink";

// ------------------------------------------------------------ graphiques SVG
function Scatter({ pts, xl, yl }) {
  const W = 320, H = 220, L = 40, R = 14, T = 30, B = 34;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const xm = Math.min(...xs), xM = Math.max(...xs), ym = Math.min(...ys), yM = Math.max(...ys);
  const sx = (v) => L + 14 + ((v - xm) / (xM - xm || 1)) * (W - L - R - 28);
  const sy = (v) => H - B - 10 - ((v - ym) / (yM - ym || 1)) * (H - T - B - 20);
  const showLabels = pts.length <= 8;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[400px]" role="img" aria-label={`${yl} selon ${xl}`}>
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke={C.grid} />
      <line x1={L} x2={L} y1={T} y2={H - B} stroke={C.grid} />
      <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10" fill={C.mut}>{xl} →</text>
      <text x={4} y={11} fontSize="10" fill={C.mut}>↑ {yl}</text>
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={sx(p.x)} cy={sy(p.y)} r="7" fill={i === pts.length - 1 ? C.amber : C.blue} fillOpacity=".85">
            <title>{`${p.label} : ${p.x} ; ${p.y}`}</title>
          </circle>
          {(showLabels || i === pts.length - 1) && (
            <text x={sx(p.x)} y={sy(p.y) - 11} textAnchor="middle" fontSize="9.5" fill={C.ink}>{p.label}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

function VBars({ vals, labels, line, color, fmt = f1, label }) {
  const W = 320, H = 160, T = 16, B = 26;
  const mx = Math.max(0, ...vals), mn = Math.min(0, ...vals), span = mx - mn || 1;
  const y = (v) => T + ((mx - v) / span) * (H - T - B);
  const y0 = y(0), g = W / vals.length, bw = Math.min(40, g - 10);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[400px]" role="img" aria-label={label}>
      <line x1="0" x2={W} y1={y0} y2={y0} stroke={C.grid} />
      {vals.map((v, i) => {
        const cx = g * i + g / 2, y1 = y(v);
        return (
          <g key={i}>
            <rect x={cx - bw / 2} y={Math.min(y0, y1)} width={bw} height={Math.max(2, Math.abs(y0 - y1))} rx="4" fill={color ? color(v) : C.blue} />
            <text x={cx} y={v >= 0 ? y1 - 4 : y1 + 11} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.ink}>{fmt(v)}</text>
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill={C.mut}>{labels[i]}</text>
          </g>
        );
      })}
      {line != null && (
        <>
          <line x1="0" x2={W} y1={y(line)} y2={y(line)} stroke={C.amber} strokeDasharray="4 3" />
          <text x={W} y={y(line) - 3} textAnchor="end" fontSize="9.5" fill={C.amber}>moy. {f1(line)}</text>
        </>
      )}
    </svg>
  );
}

function GroupedBars({ a, b, labels, la, lb, ca = C.teal, cb = C.coral }) {
  const W = 320, H = 160, T = 16, B = 26;
  const mx = Math.max(1, ...a, ...b), g = W / a.length, bw = Math.min(26, g / 2 - 4);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[400px]" role="img" aria-label={`${la} et ${lb}`}>
        {a.map((x, i) => {
          const cx = g * i + g / 2;
          return (
            <g key={i}>
              {[[x, cx - bw - 1, ca], [b[i], cx + 1, cb]].map(([v, x0, c], k) => {
                const h = (v / mx) * (H - T - B);
                return (
                  <g key={k}>
                    <rect x={x0} y={H - B - h} width={bw} height={Math.max(1, h)} rx="3" fill={c} />
                    <text x={x0 + bw / 2} y={H - B - h - 3} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.ink}>{f1(v)}</text>
                  </g>
                );
              })}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill={C.mut}>{labels[i]}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex gap-4 text-xs text-ink/60">
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: ca }} />{la}</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: cb }} />{lb}</span>
      </div>
    </div>
  );
}

// Grille de couleurs : rows = [{label, cells:[{text, alpha, color}]}]
function Heat({ cols, rows }) {
  return (
    <div className="grid gap-1 text-center text-xs" style={{ gridTemplateColumns: `78px repeat(${cols.length}, 1fr)` }}>
      <div />
      {cols.map((c) => <div key={c} className="py-0.5 font-semibold text-ink/50">{c}</div>)}
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <div className="truncate py-1.5 text-left text-ink/60">{r.label}</div>
          {r.cells.map((c, i) => (
            <div key={i} className="rounded py-1.5 font-semibold text-navy" style={{ background: c.bg }}>{c.text}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
const tint = (rgb, a) => `rgba(${rgb},${Math.max(0.06, Math.min(0.75, a))})`;

function Track({ label, value, fill, color = C.blue, note }) {
  return (
    <div className="my-2.5">
      <div className="flex justify-between gap-2 text-sm">
        <span className="text-ink">{label}</span>
        <span className="text-xs text-ink/50">{value}</span>
      </div>
      <div className="mt-1 h-2.5 rounded-full bg-sand">
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, fill))}%`, background: color }} />
      </div>
      {note && <p className="mt-0.5 text-[11px] text-ink/40">{note}</p>}
    </div>
  );
}

function Dumbbell({ rows }) {
  return (
    <div>
      {rows.map((r) => {
        const lo = Math.min(r.w, r.l), hi = Math.max(r.w, r.l), span = hi - lo;
        const pos = (v) => (span === 0 ? 50 : 6 + ((v - lo) / span) * 88);
        const same = span === 0;
        return (
          <div key={r.label} className="my-2.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-ink/70">{r.label}</span>
              <span className="text-[11px]">
                <b style={{ color: C.teal }}>{r.fmt(r.w)}</b>
                <span className="text-ink/30"> / </span>
                <b style={{ color: C.amber }}>{r.fmt(r.l)}</b>
                {same && <span className="ml-1 text-ink/40">identique</span>}
              </span>
            </div>
            <div className="relative mt-1.5 h-2 rounded-full bg-sand">
              {!same && (
                <div className="absolute top-0 h-full rounded-full bg-ink/10" style={{ left: `${Math.min(pos(r.w), pos(r.l))}%`, width: `${Math.abs(pos(r.w) - pos(r.l))}%` }} />
              )}
              <i className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${pos(r.w)}%`, background: C.teal }} />
              <i className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${pos(r.l)}%`, background: C.amber, opacity: same ? 0.55 : 1 }} />
            </div>
          </div>
        );
      })}
      <div className="flex gap-4 text-xs text-ink/60">
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: C.teal }} />En victoire</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: C.amber }} />En défaite</span>
      </div>
    </div>
  );
}

// Moitié haute / moitié basse d'un nuage de points → une phrase lisible.
function insight(pts, xd, yd, isDiff) {
  if (pts.length < 4) return "Pas encore assez de matchs saisis (4 minimum) pour dégager une tendance.";
  const h = Math.floor(pts.length / 2);
  const sorted = [...pts].sort((a, b) => a.x - b.x);
  const m = (l) => mean(l.map((p) => p.y));
  const fmt = (v) => (isDiff ? signed(v) : f1(v));
  return `Les ${h} matchs avec le plus ${xd} : ${yd} ${fmt(m(sorted.slice(-h)))} en moyenne, contre ${fmt(m(sorted.slice(0, h)))} pour les ${h} avec le moins.`;
}

// ------------------------------------------------------------------ ÉQUIPE
const CAT_LABELS = [["up", "Adversaire plus fort"], ["even", "Niveau proche"], ["down", "Adversaire plus faible"]];
const CAT_SHORT = { up: "plus fort", even: "niveau proche", down: "plus faible" };
const CAT_STYLE = { up: "bg-amber-100 text-amber-800", even: "bg-sand text-ink/60", down: "bg-blue-50 text-blue-600" };
const LEVEL_BAND_TXT = 15;
function TeamTab({ data, teamMatches, seasonLabel, teamLabel }) {
  const [cx, setCx] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const played = data.matches;
  const withStats = teamMatches.filter((m) => m.has);

  const withLv = played.filter((m) => m.cat);
  const issuesOf = (m) => {
    const issues = [];
    const d = Math.abs(m.us - m.t.pts);
    if (d > 0) issues.push(`${d} point${d > 1 ? "s" : ""} ${m.us > m.t.pts ? "non attribué" : "en trop"}${d > 1 && m.us > m.t.pts ? "s" : ""} (score ${m.us}, joueuses ${m.t.pts})`);
    if (m.q.length === 4 && Math.abs(m.t.sec - 12000) > 90) issues.push(`temps de jeu ${mmss(m.t.sec)} au lieu de 200:00`);
    return issues;
  };
  const wins = played.filter((m) => m.us > m.them).length;
  const losses = played.filter((m) => m.us < m.them).length;

  const CROSS = [
    { label: "Balles perdues → écart final", x: (m) => m.t.to, y: (m) => m.us - m.them, xl: "balles perdues", yl: "écart final", xd: "de balles perdues", yd: "écart", diff: true },
    { label: "Interceptions → écart final", x: (m) => m.t.st, y: (m) => m.us - m.them, xl: "interceptions", yl: "écart final", xd: "d’interceptions", yd: "écart", diff: true },
    { label: "Rebonds défensifs → points encaissés", x: (m) => m.t.rd, y: (m) => m.them, xl: "rebonds défensifs", yl: "points encaissés", xd: "de rebonds défensifs", yd: "points encaissés", diff: false },
    { label: "Niveau de l’adversaire → écart final", x: (m) => m.gap, y: (m) => m.us - m.them, xl: "niveau adverse (+ = plus fort que nous)", yl: "écart final", xd: "de niveau adverse", yd: "écart", diff: true },
    { label: "Rebonds offensifs → points marqués", x: (m) => m.t.ro, y: (m) => m.us, xl: "rebonds offensifs", yl: "points marqués", xd: "de rebonds offensifs", yd: "points marqués", diff: false },
  ];
  const cr = CROSS[cx];
  const crPts = withStats.map((m) => ({ x: cr.x(m), y: cr.y(m), label: m.short })).filter((p) => p.x != null);

  // Attaque / défense par quart-temps
  const nq = Math.max(0, ...played.map((m) => m.q.length));
  const qIdx = Array.from({ length: Math.min(nq, 8) }, (_, i) => i);
  const qLabel = (i) => (i < 4 ? `Q${i + 1}` : `Prol. ${i - 3}`);
  const qAvg = (key) => qIdx.map((i) => mean(played.filter((m) => m.q[i]).map((m) => m.q[i][key])));
  const withQ = played.filter((m) => m.q.length > 0);

  // Victoires vs défaites
  const winM = withStats.filter((m) => m.us > m.them), lossM = withStats.filter((m) => m.us < m.them);
  const IND = [
    ["Balles perdues", (m) => m.t.to, f1],
    ["Interceptions", (m) => m.t.st, f1],
    ["Rebonds offensifs", (m) => m.t.ro, f1],
    ["Rebonds défensifs", (m) => m.t.rd, f1],
    ["Lancers francs réussis (%)", (m) => pct(m.t.fm, m.t.fa) ?? 0, (v) => `${Math.round(v)} %`],
    ["Réussite aux tirs (%)", (m) => pct(m.t.p2m + m.t.p3m, m.t.p2a + m.t.p3a) ?? 0, (v) => `${Math.round(v)} %`],
  ];

  // Profil collectif victoires vs défaites (radar, axes normalisés sur le max des deux)
  const RADAR = [
    ["Points", (m) => m.t.pts], ["Rebonds", (m) => rebs(m.t)], ["Passes", (m) => m.t.as],
    ["Intercept.", (m) => m.t.st], ["Fautes subies", (m) => m.t.fd], ["Tir %", (m) => pct(m.t.p2m + m.t.p3m, m.t.p2a + m.t.p3a) ?? 0],
  ];
  const radarW = RADAR.map(([, g]) => mean(winM.map(g))), radarL = RADAR.map(([, g]) => mean(lossM.map(g)));
  const radarMax = RADAR.map((_, i) => Math.max(radarW[i], radarL[i], 1));

  // Match après match (cartes 2, 4, 6, 7, 9 de la maquette)
  const mLabels = withStats.map((m) => m.short);
  const perMatch = {
    labels: mLabels,
    p2: withStats.map((m) => m.t.p2m * 2), p3: withStats.map((m) => m.t.p3m * 3), lf: withStats.map((m) => m.t.fm),
    rd: withStats.map((m) => m.t.rd), ro: withStats.map((m) => m.t.ro),
    st: withStats.map((m) => m.t.st), bl: withStats.map((m) => m.t.bl),
    fd: withStats.map((m) => m.t.fd), f: withStats.map((m) => m.t.f),
    ev: withStats.map((m) => evalOf(m.t)),
  };

  // Fautes → lancers francs (saison)
  const tot = sumOf(withStats.map((m) => m.t));

  const kpis = [
    [`${wins}V – ${losses}D`, "Bilan"],
    [played.length ? f1(mean(played.map((m) => m.us))) : "–", "Points marqués / match"],
    [played.length ? f1(mean(played.map((m) => m.them))) : "–", "Points encaissés / match"],
    [String(withStats.length), "Matchs avec statistiques"],
  ];

  // Bilan d'équipe : PDF construit à la demande (jsPDF chargé à ce moment-là).
  async function exportTeam() {
    setPdfBusy(true);
    try {
      const messages = CROSS.map((c) => {
        const pts = withStats.map((m) => ({ x: c.x(m), y: c.y(m), label: m.short })).filter((p) => p.x != null);
        return pts.length >= 4 ? `${c.label.replace(" → ", " et ")} : ${insight(pts, c.xd, c.yd, c.diff)}` : null;
      }).filter(Boolean);
      const { buildTeamSheetPdf } = await import("@/lib/teamSheetPdf");
      const { blob, fileName } = await buildTeamSheetPdf({
        team: teamLabel,
        season: seasonLabel,
        kpis,
        results: teamMatches.map((m) => ({
          date: m.short, opp: m.opp, level: m.lv ? `${m.lv.label} · ${m.lv.rank === 1 ? "1er" : `${m.lv.rank}e`}/${m.lv.size}` : "",
          cat: m.cat ? CAT_SHORT[m.cat] : "", us: m.us, them: m.them, to: m.has ? m.t.to : null, st: m.has ? m.t.st : null,
        })),
        messages,
        quarters: withQ.length ? { labels: qIdx.map(qLabel), us: qAvg("us"), them: qAvg("them") } : null,
        heat: withQ.length ? { labels: qIdx.map(qLabel), rows: withQ.map((m) => ({ label: m.short, cells: qIdx.map((i) => (m.q[i] ? m.q[i].us - m.q[i].them : null)) })) } : null,
        winLoss: winM.length && lossM.length ? IND.map(([label, get, fmt]) => ({ label, w: fmt(mean(winM.map(get))), l: fmt(mean(lossM.map(get))) })) : null,
        levelCats: withLv.length
          ? CAT_LABELS.map(([k, label]) => {
              const ms = withLv.filter((m) => m.cat === k);
              return { label, n: ms.length, record: ms.length ? `${ms.filter((m) => m.us > m.them).length}V – ${ms.filter((m) => m.us < m.them).length}D` : "–", avg: ms.length ? signed(mean(ms.map((m) => m.us - m.them))) : "–" };
            })
          : null,
        fouls: withStats.length ? { fd: tot.fd, fa: tot.fa, fm: tot.fm, pct: pct(tot.fm, tot.fa) ?? 0 } : null,
        reliability: withStats.map((m) => ({ label: `${m.short} ${m.opp}`, issues: issuesOf(m) })),
        perMatch,
        radar: winM.length && lossM.length ? { axes: RADAR.map((r) => r[0]), w: radarW.map((v, i) => v / radarMax[i]), l: radarL.map((v, i) => v / radarMax[i]) } : null,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex justify-end sm:col-span-2">
        <button
          type="button"
          disabled={pdfBusy || played.length === 0}
          onClick={exportTeam}
          className="rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
        >
          {pdfBusy ? "Génération…" : "Bilan équipe (PDF)"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-4">
        {kpis.map(([v, l]) => (
          <div key={l} className="rounded-card bg-white p-3 shadow-sm">
            <p className="font-display text-xl text-navy">{v}</p>
            <p className="text-xs text-ink/50">{l}</p>
          </div>
        ))}
      </div>

      <Card
        className="sm:col-span-2"
        title="Ce qui fait gagner l’équipe"
        sub="Un point = un match (ambre = le plus récent). Passe sur un point pour voir le match."
        action={
          <select value={cx} onChange={(e) => setCx(+e.target.value)} className={selectCls} aria-label="Croisement">
            {CROSS.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
          </select>
        }
      >
        {crPts.length < 2 ? <Empty>Pas encore assez de matchs avec ces données.</Empty> : (
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <Scatter pts={crPts} xl={cr.xl} yl={cr.yl} />
            <div>
              <p className="text-sm font-medium text-navy">{insight(crPts, cr.xd, cr.yd, cr.diff)}</p>
              <p className="mt-2 text-[11px] text-ink/40">Sur un petit nombre de matchs, c’est une piste de travail, pas une règle.</p>
            </div>
          </div>
        )}
      </Card>

      <Card className="sm:col-span-2" title="Niveau des adversaires" sub="Niveau de la compétition + rang dans la poule : un milieu de division 1 compte plus qu’un haut de division 2">
        {withLv.length === 0 ? (
          <Empty>Niveau indisponible : il faut le classement de la poule (synchro FFBB) et un nom de compétition avec sa division.</Empty>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              {CAT_LABELS.map(([k, label]) => {
                const ms = withLv.filter((m) => m.cat === k);
                const w = ms.filter((m) => m.us > m.them).length, l = ms.filter((m) => m.us < m.them).length;
                return (
                  <div key={k} className="rounded-lg bg-sand p-3">
                    <p className="text-xs text-ink/50">{label}</p>
                    <p className="font-display text-lg text-navy">{ms.length ? `${w}V – ${l}D` : "–"}</p>
                    <p className="text-xs text-ink/50">{ms.length ? `écart moyen ${signed(mean(ms.map((m) => m.us - m.them)))} · ${ms.length} match${ms.length > 1 ? "s" : ""}` : "aucun match"}</p>
                  </div>
                );
              })}
            </div>
            <ul className="mt-3 divide-y divide-ink/5 text-sm">
              {withLv.map((m) => {
                // Même code couleur que les cartes de match : seul NOTRE score est coloré
                // (victoire bleu, défaite rouge, nul vert), domicile à gauche.
                const ours = m.us > m.them ? "text-lagoon" : m.us < m.them ? "text-cardinal" : "text-emerald-600";
                const left = m.home ? <span className={ours}>{m.us}</span> : <span>{m.them}</span>;
                const right = m.home ? <span>{m.them}</span> : <span className={ours}>{m.us}</span>;
                return (
                  <li key={m.id} className="flex items-center gap-2.5 py-2">
                    <span className="w-10 shrink-0 text-xs font-semibold text-ink/50">{m.short}</span>
                    <span className="w-11 shrink-0 rounded-md bg-sand px-1 py-0.5 text-center text-xs font-bold text-navy" title="Rang dans la poule">
                      {m.lv.rank === 1 ? "1er" : `${m.lv.rank}ᵉ`}<span className="font-normal text-ink/40">/{m.lv.size}</span>
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate font-medium text-navy" title={m.opp}>{m.opp}</p>
                      <p className="truncate text-[11px] text-ink/45">{m.lv.label}</p>
                    </div>
                    <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${CAT_STYLE[m.cat]}`}>{CAT_SHORT[m.cat]}</span>
                    <span className="w-16 shrink-0 whitespace-nowrap text-right font-display text-base font-bold text-navy">{left} - {right}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-ink/40">Rang au dernier classement synchronisé. « Plus fort / plus faible » : écart de plus de {LEVEL_BAND_TXT} points d’échelle avec notre propre niveau moyen.</p>
          </>
        )}
      </Card>

      <Card title="Attaque et défense par quart-temps" sub="Points marqués et encaissés, en moyenne">
        {withQ.length === 0 ? <Empty>Scores par quart-temps non saisis.</Empty> : (
          <GroupedBars a={qAvg("us")} b={qAvg("them")} labels={qIdx.map(qLabel)} la="Marqués" lb="Encaissés" />
        )}
      </Card>

      <Card title="Ballons gagnés et perdus" sub="Interceptions + rebonds offensifs, contre balles perdues">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <GroupedBars a={withStats.map((m) => m.t.st + m.t.ro)} b={withStats.map((m) => m.t.to)} labels={withStats.map((m) => m.short)} la="Gagnés" lb="Perdus" />
        )}
      </Card>

      <Card title="Origine des points" sub="Points marqués à 2, à 3 et aux lancers francs, match par match">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <StackedBars labels={mLabels} series={[{ name: "2 points", color: C.blue, vals: perMatch.p2 }, { name: "3 points", color: "#7C3AED", vals: perMatch.p3 }, { name: "Lancers francs", color: C.amber, vals: perMatch.lf }]} />
        )}
      </Card>

      <Card title="Domination au rebond" sub="Rebonds défensifs et offensifs, match par match">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <StackedBars labels={mLabels} series={[{ name: "Défensifs", color: "#0F766E", vals: perMatch.rd }, { name: "Offensifs", color: "#2DD4BF", vals: perMatch.ro }]} />
        )}
      </Card>

      <Card title="Pression défensive" sub="Interceptions et contres, match par match">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <Lines labels={mLabels} series={[{ name: "Interceptions", color: "#7C3AED", vals: perMatch.st }, { name: "Contres", color: C.blue, vals: perMatch.bl }]} />
        )}
      </Card>

      <Card title="Agressivité et discipline" sub="Fautes subies (on provoque) et fautes commises">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <GroupedBars a={perMatch.fd} b={perMatch.f} labels={mLabels} la="Subies" lb="Commises" ca={C.blue} cb={C.amber} />
        )}
      </Card>

      <Card title="Évaluation collective" sub="Somme des évaluations des joueuses, match par match">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <VBars vals={perMatch.ev} labels={mLabels} color={(v) => (v >= 0 ? C.teal : C.blue)} label="Évaluation collective" />
        )}
      </Card>

      <Card title="Écart par quart-temps" sub="Nous – eux, match par match (vert : on mène, bleu : on est derrière)">
        {withQ.length === 0 ? <Empty>Scores par quart-temps non saisis.</Empty> : (
          <Heat
            cols={qIdx.map(qLabel)}
            rows={withQ.map((m) => ({
              label: m.short,
              cells: qIdx.map((i) => {
                const q = m.q[i];
                if (!q) return { text: "–", bg: C.soft };
                const d = q.us - q.them;
                return { text: `${d > 0 ? "+" : ""}${d}`, bg: d >= 0 ? tint("22,199,154", 0.15 + d / 25) : tint("46,134,222", 0.12 + Math.abs(d) / 40) };
              }),
            }))}
          />
        )}
      </Card>

      <Card className="sm:col-span-2" title="Profil collectif : victoires vs défaites" sub="Ce qui change quand on gagne (moyennes par match)">
        {winM.length === 0 || lossM.length === 0 ? (
          <Empty>Il faut au moins une victoire et une défaite avec statistiques.</Empty>
        ) : (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Radar
              axes={RADAR.map((r) => r[0])}
              series={[
                { name: "Victoires", color: C.teal, vals: radarW.map((v, i) => v / radarMax[i]) },
                { name: "Défaites", color: C.amber, vals: radarL.map((v, i) => v / radarMax[i]) },
              ]}
            />
            <Dumbbell rows={IND.map(([label, get, fmt]) => ({ label, w: mean(winM.map(get)), l: mean(lossM.map(get)), fmt }))} />
          </div>
        )}
      </Card>

      <Card className="sm:col-span-2" title="Des fautes aux points" sub="Sur tous les matchs avec statistiques : fautes subies, lancers francs tentés, puis réussis">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <>
            <Track label="Fautes subies" value={tot.fd} fill={100} />
            <Track label="Lancers francs tentés" value={tot.fa} fill={(tot.fa / Math.max(tot.fd, tot.fa, 1)) * 100} />
            <Track label="Lancers francs réussis" value={`${tot.fm} (${pct(tot.fm, tot.fa) ?? 0} %)`} fill={(tot.fm / Math.max(tot.fd, tot.fa, 1)) * 100} color={C.amber} />
            <p className="text-xs text-ink/50">{tot.fa - tot.fm} points possibles encore à aller chercher sur la ligne.</p>
          </>
        )}
      </Card>

      <Card className="sm:col-span-2" title="Fiabilité des données" sub="Vérification de chaque match saisi : une saisie incomplète peut fausser les graphiques">
        {withStats.length === 0 ? <Empty>Pas encore de statistiques saisies.</Empty> : (
          <ul className="space-y-1.5 text-sm">
            {withStats.map((m) => {
              const issues = issuesOf(m);
              return (
                <li key={m.id} className="flex items-start gap-2">
                  <span className={`mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${issues.length ? "bg-amber-500" : "bg-emerald-500"}`} />
                  <span className="min-w-0"><span className="font-semibold text-navy">{m.short}</span>{" · "}<span className="text-ink/60">{issues.length ? issues.join(" ; ") : "données complètes"}</span></span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

// -------------------------------------------------------------- INDIVIDUEL
const STRENGTHS = [
  ["pts", "marquer des points"], ["reb", "prendre des rebonds"], ["as", "faire des passes"],
  ["st", "intercepter des ballons"], ["bl", "contrer"],
];

function playerAgg(rows) {
  const t = sumOf(rows.map((r) => r.t));
  return { t, per20: (k) => (t.sec > 0 ? (k === "reb" ? rebs(t) : t[k]) / t.sec * 1200 : 0) };
}

function IndividualTab({ data, rowsByPlayer, matchById, defaultPlayerId, seasonLabel }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [evMode, setEvMode] = useState("match");
  const eligible = data.players.filter((p) => (rowsByPlayer.get(p.id) ?? []).length > 0);
  const [pid, setPid] = useState(eligible.some((p) => p.id === defaultPlayerId) ? defaultPlayerId : eligible[0]?.id ?? "");
  if (eligible.length === 0) return <Empty>Pas encore de statistiques par joueuse.</Empty>;

  const rows = (rowsByPlayer.get(pid) ?? []).filter((r) => r.t.sec > 0);
  const me = playerAgg(rows);
  const lab = (r) => matchById.get(r.m)?.short ?? "";

  // Moyenne de l'équipe (par 20 min) : les joueuses avec au moins 5 minutes jouées
  const teamAgg = eligible.map((p) => playerAgg((rowsByPlayer.get(p.id) ?? []).filter((r) => r.t.sec > 0))).filter((a) => a.t.sec >= 300);
  const teamMean = (k) => mean(teamAgg.map((a) => a.per20(k)));
  const enough = me.t.sec >= 300;
  const rel = STRENGTHS.map(([k, label]) => ({ label, s: teamMean(k) > 0 ? (me.per20(k) - teamMean(k)) / teamMean(k) : null })).filter((x) => x.s != null);
  const tm = teamMean("to");
  if (tm > 0) rel.push({ label: "garder le ballon", s: (tm - me.per20("to")) / tm });
  rel.sort((a, b) => b.s - a.s);
  const forts = rel.filter((x) => x.s > 0).slice(0, 2);
  const axes = [...rel].reverse().filter((x) => x.s <= 0.15).slice(0, 2);

  const evals = rows.map((r) => (evalOf(r.t) / r.t.sec) * 1200);
  const evAvg = me.t.sec > 0 ? (evalOf(me.t) / me.t.sec) * 1200 : 0;
  const evMatch = rows.map((r) => evalOf(r.t));

  // Match après match (cartes 4, 5, 6, 8, 9 de la maquette) : sert à l'écran et au PDF
  const per = {
    labels: rows.map(lab),
    rd: rows.map((r) => r.t.rd), ro: rows.map((r) => r.t.ro),
    tir: rows.map((r) => pct(r.t.p2m + r.t.p3m, r.t.p2a + r.t.p3a)), lf: rows.map((r) => pct(r.t.fm, r.t.fa)),
    st: rows.map((r) => r.t.st), bl: rows.map((r) => r.t.bl),
    fd: rows.map((r) => r.t.fd), f: rows.map((r) => r.t.f),
    ev: evMatch, ev20: evals,
  };

  // Balles perdues par quart-temps (cumul de la saison)
  const periods = [...new Set(rows.flatMap((r) => Object.keys(r.q ?? {}).map(Number)))].sort((a, b) => a - b);
  const qSum = (k) => periods.map((p) => rows.reduce((s, r) => s + (r.q?.[p]?.[k] ?? 0), 0));
  const qTo = qSum("to"), qPts = qSum("pts");

  // Tendance : dernier match vs moyenne de ses matchs précédents
  const last = rows[rows.length - 1];
  const prev = rows.slice(0, -1);
  const TABLE = [
    ["Points", (s) => s.pts, false], ["Rebonds", rebs, false], ["Passes décisives", (s) => s.as, false],
    ["Interceptions", (s) => s.st, false], ["Contres", (s) => s.bl, false], ["Balles perdues", (s) => s.to, true],
  ];
  const Arrow = ({ get, inverse }) => {
    if (!last || prev.length === 0) return <span className="text-ink/30">–</span>;
    const d = get(last.t) - mean(prev.map((r) => get(r.t)));
    if (Math.abs(d) < 0.5) return <span className="text-ink/40">=</span>;
    const good = inverse ? d < 0 : d > 0;
    return <span className={good ? "font-bold text-emerald-600" : "font-bold text-blue-500"}>{d > 0 ? "↑" : "↓"}</span>;
  };
  const best = (get) => rows.reduce((b, r) => (b == null || get(r.t) > get(b.t) ? r : b), null);
  const RECORDS = [["Points", (s) => s.pts], ["Rebonds", rebs], ["Interceptions", (s) => s.st], ["Évaluation", evalOf]];

  // Pistes d'objectifs, à partir de sa propre moyenne
  const avgOf = (get) => mean(rows.map((r) => get(r.t)));
  const GOALS = [
    { label: "Balles perdues par match", cur: avgOf((s) => s.to), goal: Math.max(1, Math.round(avgOf((s) => s.to)) - 1), cap: true },
    { label: "Rebonds par match", cur: avgOf(rebs), goal: Math.round(avgOf(rebs)) + 1, cap: false },
    { label: "Points par match", cur: avgOf((s) => s.pts), goal: Math.round(avgOf((s) => s.pts)) + 1, cap: false },
  ];

  // Selon le niveau de l'adversaire (plus fort / proche / plus faible que nous)
  const byCat = CAT_LABELS.map(([k, label]) => ({ k, label, rs: rows.filter((r) => matchById.get(r.m)?.cat === k) })).filter((x) => x.rs.length > 0);
  const catStats = byCat.map(({ label, rs }) => {
    const t = sumOf(rs.map((r) => r.t));
    return { label, n: rs.length, ev: t.sec > 0 ? (evalOf(t) / t.sec) * 1200 : 0, pts: t.pts / rs.length, reb: rebs(t) / rs.length, to: t.to / rs.length };
  });

  // Fiche joueuse : un PDF d'une page, construit à la demande (jsPDF chargé à ce moment-là).
  async function exportSheet() {
    setPdfBusy(true);
    try {
      const entries = eligible.map((p) => ({ p, rows: (rowsByPlayer.get(p.id) ?? []).filter((r) => r.t.sec > 0) })).filter((e) => e.rows.length > 0);
      const avgVal = (e, k) => {
        const g = CATS.find((c) => c[0] === k)[2];
        return g(sumOf(e.rows.map((r) => r.t))) / e.rows.length;
      };
      const mine = (computeAtouts(entries, avgVal).get(pid) ?? []).sort((a, b) => b.top - a.top);
      const { buildPlayerSheetPdf } = await import("@/lib/playerSheetPdf");
      const { blob, fileName } = await buildPlayerSheetPdf({
        name: eligible.find((p) => p.id === pid)?.name ?? "",
        season: seasonLabel,
        games: rows.length,
        secTotal: me.t.sec,
        avg: { pts: avgOf((s) => s.pts), reb: avgOf(rebs), as: avgOf((s) => s.as), st: avgOf((s) => s.st), bl: avgOf((s) => s.bl), to: avgOf((s) => s.to), ev20: evAvg, ft: `${me.t.fm}/${me.t.fa}` },
        atouts: mine.map((a) => ({ label: ATOUTS[a.k], top: a.top })),
        forts: forts.map((x) => x.label),
        axes: axes.map((x) => x.label),
        matches: rows.map((r, i) => {
          const m = matchById.get(r.m);
          return { label: m ? `${m.short} ${m.opp}` : "", result: m ? `${m.us > m.them ? "V" : m.us < m.them ? "D" : "N"} ${m.us}-${m.them}` : "", level: m?.lv ? `${m.lv.label} · ${m.lv.rank}/${m.lv.size}` : "", min: Math.round(r.t.sec / 60), pts: r.t.pts, reb: rebs(r.t), as: r.t.as, st: r.t.st, to: r.t.to, ev20: evals[i] };
        }),
        records: RECORDS.map(([name, get]) => { const b = best(get); return b && get(b.t) > 0 ? { name, value: get(b.t), match: lab(b) } : null; }).filter(Boolean),
        goals: GOALS.map((g) => ({ label: g.label, cur: g.cur, goal: g.goal, cap: g.cap, ok: g.cap ? g.cur <= g.goal : g.cur >= g.goal })),
        byCat: catStats,
        perMatch: per,
        shots: { p2a: me.t.p2a, p3a: me.t.p3a, fa: me.t.fa },
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <label htmlFor="stats-player" className="text-sm font-semibold text-navy">Joueuse</label>
        <select id="stats-player" value={pid} onChange={(e) => setPid(e.target.value)} className={selectCls}>
          {eligible.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="text-xs text-ink/50">{rows.length} match{rows.length > 1 ? "s" : ""} · {mmss(me.t.sec)} de jeu</span>
        <button
          type="button"
          disabled={pdfBusy || rows.length === 0}
          onClick={exportSheet}
          className="ml-auto rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
        >
          {pdfBusy ? "Génération…" : "Fiche joueuse (PDF)"}
        </button>
      </div>

      <Card className="sm:col-span-2" title="Points forts et à travailler" sub="Par rapport à la moyenne de l’équipe, à temps de jeu égal (par 20 min)">
        {!enough ? <Empty>Pas encore assez de temps de jeu (5 minutes minimum) pour comparer.</Empty> : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-sm font-bold text-emerald-600">Points forts</p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {forts.length ? forts.map((x) => <li key={x.label}>Très présente pour {x.label}</li>) : <li>Elle progresse partout, continue !</li>}
              </ul>
            </div>
            <div>
              <p className="text-sm font-bold text-blue-500">À travailler</p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {axes.length ? axes.map((x) => <li key={x.label}>Axe : {x.label}</li>) : <li>Rien d’urgent</li>}
              </ul>
            </div>
          </div>
        )}
      </Card>

      <Card title="Évaluation (ÉVAL)" sub="Match après match, trait = sa moyenne">
        <div className="mb-1"><Segmented value={evMode} onChange={setEvMode} options={[["match", "Par match"], ["20", "Par 20 min"]]} /></div>
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <VBars
            vals={evMode === "match" ? evMatch : evals}
            labels={rows.map(lab)}
            line={evMode === "match" ? mean(evMatch) : evAvg}
            color={(v) => (v >= 0 ? C.teal : C.blue)}
            label={evMode === "match" ? "Évaluation par match" : "Évaluation par 20 minutes"}
          />
        )}
      </Card>

      <Card title="Balles perdues et temps de jeu" sub="Balles perdues par match, minutes jouées sous le nom du match">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <VBars vals={rows.map((r) => r.t.to)} labels={rows.map((r) => `${lab(r)} · ${Math.round(r.t.sec / 60)}’`)} fmt={(v) => String(v)} color={() => C.blue} label="Balles perdues et minutes" />
        )}
      </Card>

      <Card title="Rebonds par match" sub="Rebonds défensifs et offensifs">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <StackedBars labels={per.labels} series={[{ name: "Défensifs", color: "#0F766E", vals: per.rd }, { name: "Offensifs", color: "#2DD4BF", vals: per.ro }]} />
        )}
      </Card>

      <Card title="Réussite aux tirs" sub="Tirs à 2 et 3 points, et lancers francs (en %) : un match sans tentative n’a pas de point">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <Lines labels={per.labels} max={100} suffix=" %" series={[{ name: "Tirs", color: C.blue, vals: per.tir }, { name: "Lancers francs", color: C.teal, vals: per.lf }]} />
        )}
      </Card>

      <Card title="Activité défensive" sub="Interceptions et contres par match">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <GroupedBars a={per.st} b={per.bl} labels={per.labels} la="Interceptions" lb="Contres" ca="#7C3AED" cb={C.blue} />
        )}
      </Card>

      <Card title="Duel physique" sub="Fautes subies (elle en provoque) et fautes commises">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <Lines labels={per.labels} series={[{ name: "Fautes subies", color: C.blue, vals: per.fd }, { name: "Fautes commises", color: C.amber, vals: per.f }]} />
        )}
      </Card>

      <Card title="Sélection de tirs" sub="Répartition de ses tirs tentés sur la période">
        {me.t.p2a + me.t.p3a + me.t.fa === 0 ? <Empty>Aucun tir tenté.</Empty> : (
          <Donut parts={[{ label: "Tirs à 2 points", value: me.t.p2a, color: C.blue }, { label: "Tirs à 3 points", value: me.t.p3a, color: "#7C3AED" }, { label: "Lancers francs", value: me.t.fa, color: C.amber }]} />
        )}
      </Card>

      <Card title="Dans quel quart-temps ?" sub="Cumul sur la saison : points marqués et balles perdues">
        {periods.length === 0 ? <Empty>Détail par quart-temps non disponible (import TeamStats).</Empty> : (
          <Heat
            cols={periods.map((p) => (p <= 4 ? `Q${p}` : `Prol. ${p - 4}`))}
            rows={[
              { label: "Points", cells: qPts.map((v) => ({ text: v, bg: tint("245,166,35", v / Math.max(...qPts, 1) * 0.7) })) },
              { label: "Balles perdues", cells: qTo.map((v) => ({ text: v, bg: tint("46,134,222", v / Math.max(...qTo, 1) * 0.7) })) },
            ]}
          />
        )}
      </Card>

      <Card title="Bilan et tendance" sub="Moyenne par match ; flèche = dernier match comparé à ses matchs précédents">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink/50"><th className="py-1 font-semibold">&nbsp;</th><th className="font-semibold">Moy.</th><th className="font-semibold">Dernier</th><th className="font-semibold">Tendance</th></tr>
          </thead>
          <tbody>
            {TABLE.map(([name, get, inverse]) => (
              <tr key={name} className="border-t border-ink/5">
                <td className="py-1.5">{name}</td>
                <td className="font-semibold text-navy">{f1(avgOf(get))}</td>
                <td>{last ? get(last.t) : "–"}</td>
                <td><Arrow get={get} inverse={inverse} /></td>
              </tr>
            ))}
            <tr className="border-t border-ink/5">
              <td className="py-1.5">Lancers francs</td>
              <td className="font-semibold text-navy">{me.t.fm}/{me.t.fa}</td>
              <td>{last ? `${last.t.fm}/${last.t.fa}` : "–"}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </Card>

      <Card title="Records de la saison" sub="Son meilleur match sur chaque critère">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : (
          <ul className="space-y-1.5 text-sm">
            {RECORDS.map(([name, get]) => {
              const b = best(get);
              return b && get(b.t) > 0 ? (
                <li key={name} className="flex justify-between gap-2">
                  <span>{name}</span>
                  <span><b className="text-navy">{get(b.t)}</b> <span className="text-xs text-ink/50">({lab(b)})</span></span>
                </li>
              ) : null;
            })}
          </ul>
        )}
      </Card>

      {catStats.length > 0 && (
        <Card className="sm:col-span-2" title="Selon le niveau de l’adversaire" sub="Ses moyennes face aux équipes plus fortes, de niveau proche ou plus faibles">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink/50"><th className="py-1 font-semibold">Adversaire</th><th className="font-semibold">Matchs</th><th className="font-semibold">Éval/20</th><th className="font-semibold">Pts</th><th className="font-semibold">Reb</th><th className="font-semibold">BP</th></tr>
            </thead>
            <tbody>
              {catStats.map((c) => (
                <tr key={c.label} className="border-t border-ink/5">
                  <td className="py-1.5">{c.label}</td><td>{c.n}</td>
                  <td className="font-semibold text-navy">{f1(c.ev)}</td><td>{f1(c.pts)}</td><td>{f1(c.reb)}</td><td>{f1(c.to)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card className="sm:col-span-2" title="Pistes d’objectifs" sub="Calculées à partir de sa propre moyenne, à fixer avec la coach">
        {rows.length === 0 ? <Empty>Pas de temps de jeu.</Empty> : GOALS.map((g) => {
          const ok = g.cap ? g.cur <= g.goal : g.cur >= g.goal;
          const fill = g.cap ? (g.goal / Math.max(g.cur, 0.1)) * 100 : (g.cur / Math.max(g.goal, 0.1)) * 100;
          return <Track key={g.label} label={g.label} value={`${f1(g.cur)} · objectif ${g.cap ? "≤" : "≥"} ${g.goal}${ok ? " ✓" : ""}`} fill={fill} color={ok ? C.teal : C.blue} />;
        })}
      </Card>
    </div>
  );
}

// -------------------------------------------------------------- CLASSEMENT
const CATS = [
  ["pts", "Points", (s) => s.pts],
  ["reb", "Rebonds", rebs],
  ["as", "Passes décisives", (s) => s.as],
  ["st", "Interceptions", (s) => s.st],
  ["bl", "Contres", (s) => s.bl],
  ["pos", "Actions positives", positives],
  ["ev", "Évaluation", evalOf],
  ["ft", "Lancers francs réussis", (s) => s.fm],
  ["gain", "Ballons gagnés", (s) => s.st + s.ro],
  ["min", "Temps de jeu", (s) => s.sec / 60],
];
const ATOUTS = { pts: "Points", reb: "Rebonds", as: "Passes", st: "Interceptions", bl: "Contres", ft: "Lancers francs", gain: "Ballons gagnés" };

// Atouts : meilleure (★) ou 2ᵉ de l'équipe sur un critère positif. Seules les
// joueuses avec au moins 10 minutes de jeu au total en ont, sinon un seul
// rebond en 2 minutes suffirait à décrocher une étoile.
function computeAtouts(entries, valueOf) {
  const atouts = new Map();
  const credible = entries.filter((e) => e.rows.reduce((s, r) => s + r.t.sec, 0) >= 600);
  Object.keys(ATOUTS).forEach((k) => {
    const vals = credible.map((e) => valueOf(e, k)).filter((v) => v > 0).sort((a, b) => b - a);
    if (!vals.length) return;
    const second = vals[1] ?? vals[0];
    credible.forEach((e) => {
      const v = valueOf(e, k);
      if (v > 0 && v >= second) {
        const list = atouts.get(e.p.id) ?? [];
        list.push({ k, top: v === vals[0] });
        atouts.set(e.p.id, list);
      }
    });
  });
  return atouts;
}

function RankingTab({ data, rowsByPlayer, lastMatchId }) {
  const [cat, setCat] = useState("pts");
  const [mode, setMode] = useState("avg");
  const get = CATS.find((c) => c[0] === cat)[2];

  const entries = data.players.map((p) => {
    const rows = (rowsByPlayer.get(p.id) ?? []).filter((r) => r.t.sec > 0);
    const lastRow = rows.find((r) => r.m === lastMatchId);
    return { p, rows, lastRow, games: rows.length };
  }).filter((e) => (mode === "last" ? e.lastRow : e.games > 0));

  const valueOf = (e, k, md = mode) => {
    const g = CATS.find((c) => c[0] === k)[2];
    if (md === "last") return g(e.lastRow.t);
    const total = g(sumOf(e.rows.map((r) => r.t)));
    return md === "avg" ? total / e.games : total;
  };
  const show = (v) => (cat === "min" ? mmss(v * 60) : mode === "avg" ? f1(v) : String(Math.round(v * 10) / 10).replace(".", ","));

  const ranked = entries.map((e) => ({ e, v: valueOf(e, cat) })).sort((a, b) => b.v - a.v);
  const mx = Math.max(...ranked.map((r) => r.v), 0) || 1;

  const atouts = computeAtouts(entries, valueOf);

  const lastTrend = (e) => {
    if (mode !== "last" || e.rows.length < 2) return null;
    const cur = get(e.lastRow.t), avg = mean(e.rows.filter((r) => r !== e.lastRow).map((r) => get(r.t)));
    if (Math.abs(cur - avg) < 0.5) return "=";
    return cur > avg ? "↑" : "↓";
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={selectCls} aria-label="Critère du classement">
          {CATS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <Segmented value={mode} onChange={setMode} options={[["last", "Dernier match"], ["avg", "Moyenne"], ["sum", "Cumul"]]} />
      </div>
      <p className="text-xs text-ink/50">
        {mode === "last" ? "Dernier match avec statistiques, les joueuses qui n’ont pas joué n’apparaissent pas." : mode === "avg" ? "Moyenne par match jouée, sur la période sélectionnée." : "Total sur la période sélectionnée."}{" "}
        Le but : repérer ce que chacune apporte à l’équipe.
      </p>
      <div className="rounded-card bg-white p-4 shadow-sm">
        {ranked.length === 0 ? <Empty>Aucune statistique pour cette sélection.</Empty> : ranked.map(({ e, v }, i) => {
          const chips = (atouts.get(e.p.id) ?? []).sort((a, b) => b.top - a.top).slice(0, 3);
          const tr = lastTrend(e);
          return (
            <div key={e.p.id} className="flex items-center gap-3 border-t border-ink/5 py-2.5 first:border-t-0">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i === 0 && v > 0 ? "bg-amber-400 text-navy" : "bg-sand text-ink/60"}`}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold text-navy">
                    {e.p.name}
                    {mode !== "last" && <span className="ml-1.5 text-xs font-normal text-ink/40">{e.games} match{e.games > 1 ? "s" : ""}</span>}
                  </span>
                  <span className="font-display text-base text-navy">
                    {show(v)}
                    {tr && <span className={`ml-1 text-xs ${tr === "↑" ? "text-emerald-600" : tr === "↓" ? "text-blue-500" : "text-ink/40"}`}>{tr}</span>}
                  </span>
                </div>
                <div className="my-1 h-2 rounded-full bg-sand">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(2, (v / mx) * 100)}%`, background: i === 0 && v > 0 ? C.amber : C.blue }} />
                </div>
                <div className="flex min-h-[20px] flex-wrap gap-1">
                  {chips.map((c) => (
                    <span key={c.k} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.top ? "bg-amber-100 text-amber-800" : "border border-ink/15 text-ink/50"}`}>
                      {c.top ? "★ " : ""}{ATOUTS[c.k]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -------------------------------------------------------------------- RACINE
export default function StatsDashboard({ data: rawData, defaultPlayerId, seasonLabel, teamLabel }) {
  const [tab, setTab] = useState("equipe");

  const { data, teamMatches, rowsByPlayer, matchById, lastMatchId, missingNew } = useMemo(() => {
    const data = { ...rawData, matches: withOpponentLevels(rawData.matches) };
    const matchById = new Map(data.matches.map((m) => [m.id, m]));
    const rowsByPlayer = new Map();
    for (const r of data.rows) {
      if (!rowsByPlayer.has(r.p)) rowsByPlayer.set(r.p, []);
      rowsByPlayer.get(r.p).push(r);
    }
    for (const list of rowsByPlayer.values()) {
      list.sort((a, b) => String(matchById.get(a.m)?.date ?? "").localeCompare(String(matchById.get(b.m)?.date ?? "")));
    }
    const teamMatches = data.matches.map((m) => {
      const rs = data.rows.filter((r) => r.m === m.id);
      const t = sumOf(rs.map((r) => r.t));
      return { ...m, t, has: rs.length > 0 && t.sec > 0 };
    });
    const withStats = teamMatches.filter((m) => m.has);
    const all = sumOf(data.rows.map((r) => r.t));
    return {
      data,
      teamMatches,
      rowsByPlayer,
      matchById,
      lastMatchId: withStats[withStats.length - 1]?.id ?? null,
      missingNew: data.rows.length > 0 && all.st + all.to + all.bl + all.ba === 0,
    };
  }, [rawData]);

  if (rawData.rows.length === 0) {
    return (
      <div className="rounded-card bg-white p-6 text-center text-sm text-ink/50 shadow-sm">
        Pas encore de statistiques par joueuse. Elles se chargent depuis la feuille de match (« Charger depuis TeamStats »).
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Segmented value={tab} onChange={setTab} options={[["equipe", "Équipe"], ["indiv", "Individuel"], ["classement", "Classement"]]} />
      {missingNew && (
        <p className="rounded-card bg-amber-50 p-3 text-xs text-amber-900">
          Interceptions, balles perdues et contres sont à 0 sur tous les matchs : les statistiques ont été importées avant
          l’ajout de ces colonnes. Ouvre la feuille du match puis « Charger depuis TeamStats » pour les récupérer.
        </p>
      )}
      {tab === "equipe" && <TeamTab data={data} teamMatches={teamMatches} seasonLabel={seasonLabel} teamLabel={teamLabel} />}
      {tab === "indiv" && <IndividualTab data={data} rowsByPlayer={rowsByPlayer} matchById={matchById} defaultPlayerId={defaultPlayerId} seasonLabel={seasonLabel} />}
      {tab === "classement" && <RankingTab data={data} rowsByPlayer={rowsByPlayer} lastMatchId={lastMatchId} />}
    </div>
  );
}

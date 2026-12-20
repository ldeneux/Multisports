// Lecture d'un calendrier de compétitions de natation au format PDF (ex. « Calendrier général du
// Rhône » : tableau Intitulé | Bassin | Lieux | Dates | Organisation | Modalités).
// On ne se fie pas à l'ordre du texte du PDF mais aux POSITIONS : chaque ligne du tableau est
// ancrée sur sa cellule « Bassin » (25 m / 50 m), et les cellules sur plusieurs lignes
// (intitulé, lieu, modalités...) sont rattachées à la ligne d'ancrage la plus proche.
// Module serveur : il utilise pdf-parse (voir next.config.mjs, serverComponentsExternalPackages).

import pdfParse from "pdf-parse/lib/pdf-parse.js";

const MONTHS = {
  janv: 1, jan: 1, janvier: 1, fevr: 2, fev: 2, fevrier: 2, mars: 3, mar: 3, avr: 4, avril: 4, mai: 5,
  juin: 6, juil: 7, juillet: 7, aout: 8, sept: 9, sep: 9, septembre: 9, oct: 10, octobre: 10,
  nov: 11, novembre: 11, dec: 12, decembre: 12,
};

const strip = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const clean = (s) => String(s ?? "").replace(/[\u00a0\s]+/g, " ").trim();
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// ---------------------------------------------------------------------------- dates
// Formats rencontrés : « 10 au 11 octobre 2026 », « 17 et 18 octobre 2026 », « 15/10/2026 »,
// « 29/10 au 01/11 2026 », « 27 au 29/11/2026 », « 07-nov-26 », « 30-janv-27 », « 29-mai »,
// « 19-20 et 21/03/2027 », « 19/20 et 21/03/2027 », « 5 ET 6 JUIN 2027 », « A confirmer 02 AU 04/07/2027 »...
// Renvoie { start, end, nbDays } (dates ISO) ou null. `seasonStart` = année de début de saison
// (2026 pour 2026-2027), utilisée quand l'année n'est pas écrite (« 29-mai » → 2027).
export function parseDateRange(raw, seasonStart) {
  let s = strip(raw).toLowerCase().replace(/a confirmer/g, " ").replace(/[\u00a0\s]+/g, " ").trim();
  if (!s) return null;
  // « 07-nov-26 » / « 29-mai » : le tiret fait partie de la date → « 07 nov 26 » / « 29 mai »
  s = s.replace(/(\d{1,2})\s*-\s*([a-z]{3,9})\.?(?:\s*-\s*(\d{2,4}))?/g, (m, d, mo, y) =>
    MONTHS[mo] ? `${d} ${mo}${y ? " " + y : ""}` : m);
  // séparateurs de liste : « au », « et », tiret entre deux nombres
  s = s.replace(/\b(au|et)\b/g, "|").replace(/(\d)\s*-\s*(\d)/g, "$1|$2");
  const yearOf = (v) => (v ? (v.length <= 2 ? 2000 + Number(v) : Number(v)) : undefined);

  const parts = [];
  for (const piece of s.split("|").map((p) => p.trim()).filter(Boolean)) {
    let m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(piece);
    if (m && Number(m[2]) > 12) {           // « 19/20 » = les jours 19 et 20, pas le 19 du mois 20
      parts.push({ d: Number(m[1]) }, { d: Number(m[2]) });
      continue;
    }
    m = /^(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?(?:\s+(\d{4}))?$/.exec(piece);
    if (m) { parts.push({ d: Number(m[1]), mo: Number(m[2]), y: yearOf(m[3] ?? m[4]) }); continue; }
    m = /^(\d{1,2})\s+([a-z]{3,9})\.?(?:\s+(\d{2,4}))?$/.exec(piece);
    if (m && MONTHS[m[2]]) { parts.push({ d: Number(m[1]), mo: MONTHS[m[2]], y: yearOf(m[3]) }); continue; }
    m = /^(\d{1,2})$/.exec(piece);
    if (m) { parts.push({ d: Number(m[1]) }); continue; }
    return null;
  }
  if (parts.length === 0) return null;

  // le mois et l'année écrits à la fin valent pour les jours qui précèdent
  const last = parts[parts.length - 1];
  if (!last.mo) return null;
  if (!last.y) last.y = last.mo >= 8 ? seasonStart : seasonStart + 1;
  for (let i = parts.length - 2; i >= 0; i--) {
    const p = parts[i], next = parts[i + 1];
    if (!p.mo) p.mo = next.mo;
    if (!p.y) p.y = p.mo > next.mo ? next.y - 1 : next.y;     // « 29/12 au 02/01/2027 »
  }
  const valid = (p) => {
    const dt = new Date(Date.UTC(p.y, p.mo - 1, p.d));
    return dt.getUTCFullYear() === p.y && dt.getUTCMonth() === p.mo - 1 && dt.getUTCDate() === p.d;
  };
  const a = parts[0], b = last;
  if (!valid(a) || !valid(b)) return null;
  const days = Math.round((Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d)) / 86400000) + 1;
  return { start: iso(a.y, a.mo, a.d), end: iso(b.y, b.mo, b.d), nbDays: days >= 1 && days <= 31 ? days : 1 };
}

// ------------------------------------------------------------------- petits formatages
export function categoriesFrom(...texts) {
  const t = strip(texts.join(" "));
  const out = [];
  for (const m of t.matchAll(/\bU\s?(\d{2})\b/gi)) {
    const c = `U${m[1]}`;
    if (!out.includes(c)) out.push(c);
  }
  [["Avenirs", /avenirs?/i], ["Benjamins", /benj/i], ["Juniors", /junior/i], ["Seniors", /senior/i], ["Maîtres", /maitre/i]]
    .forEach(([label, re]) => { if (re.test(t) && !out.includes(label)) out.push(label); });
  return out.join(", ");
}

const SMALL = new Set(["de", "du", "des", "la", "le", "les", "en", "sur", "sous", "et", "d", "l"]);
export function prettyPlace(raw) {
  let s = clean(raw).replace(/(?<=[A-Za-z])0(?=[A-Za-z])/g, "O");   // « MONTLUC0N » → « MONTLUCON »
  if (!s || /^\?+$/.test(s)) return "";
  return s.toLowerCase().replace(/[^\s/\-']+/g, (w, i) => {
    if (i > 0 && SMALL.has(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  });
}

// ------------------------------------------------------------------ lecture du PDF
const RE_BASSIN = /^(25|50)\s*m$/i;
const RE_ORG = /^(club\s*\/\s*cd\s*69|cd\s*69\s*\/\s*club|cd\s*69|ligue|ffn|club)$/i;
const RE_DATE = /(\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*-?\s*(?:janv|jan|fev|mars|avr|mai|juin|juil|aout|sept|oct|nov|dec)[a-z]*)/i;
const RE_NOISE = /^(intitul|bassin$|lieux?$|dates?$|organisation$|modalit)|cdr69|calendrier d[ée]partemental|p[ée]riode \d|^t\d\s*-|^comp[ée]titions (du|de|ma|ffn)|^image$/i;
const RE_ASSEMBLEE = /^(AG\b|assembl)/i;

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

// Regroupe les morceaux de texte d'une page en lignes (même hauteur) puis en cellules (morceaux voisins).
function pageCells(items) {
  const sorted = items.filter((i) => i.s && i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of sorted) {
    const l = lines.find((ln) => Math.abs(ln.y - it.y) <= 2.5);
    if (l) l.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  }
  const cells = [];
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    let cur = null;
    for (const it of l.items) {
      const x2 = it.x + it.w;
      if (cur && it.x - cur.x2 < 6) {
        cur.t += (it.x - cur.x2 > 0.8 ? " " : "") + it.s;
        cur.x2 = x2;
      } else {
        cur = { t: it.s, x: it.x, x2, y: l.y };
        cells.push(cur);
      }
    }
  }
  cells.forEach((c) => { c.t = clean(c.t); });
  return cells.filter((c) => c.t);
}

function rowsOfPage(page, seasonStart) {
  // Tout ce qui est au-dessus de l'en-tête du tableau (titre, date d'édition...) est ignoré.
  const all = pageCells(page.items);
  const header = all.find((c) => /^intitul/i.test(c.t));
  let cells = all.filter((c) => !RE_NOISE.test(c.t) && (!header || c.y <= header.y + 2));
  const kind = (c) => (RE_BASSIN.test(c.t) ? "bassin" : RE_ORG.test(c.t) ? "org"
    : RE_DATE.test(strip(c.t)) && c.t.length <= 45 && /\d/.test(c.t) ? "date" : null);
  cells.forEach((c) => { c.kind = kind(c); });

  // Lignes d'ancrage : la cellule « Bassin » (ou une assemblée générale, qui n'a pas de bassin)
  let anchors = cells.filter((c) => c.kind === "bassin");
  cells.filter((c) => !c.kind && RE_ASSEMBLEE.test(c.t)).forEach((c) => anchors.push(c));
  if (anchors.length === 0) return [];
  anchors.forEach((a) => { a.anchor = true; });

  // Colonnes de texte (intitulé / lieu / modalités) : position horizontale typique, relevée sur les lignes d'ancrage
  const same = (c, a) => Math.abs(c.y - a.y) <= 2.5;
  const xs = { title: [], lieu: [], modal: [] };
  for (const a of anchors.filter((x) => x.kind === "bassin")) {
    const line = cells.filter((c) => same(c, a)).sort((p, q) => p.x - q.x);
    const first = line[0];
    if (first && first !== a && first.x < a.x && !first.kind) xs.title.push(first.x);
    const iDate = line.findIndex((c) => c.kind === "date");
    const iBassin = line.indexOf(a);
    if (iDate > iBassin + 1) xs.lieu.push(line[iBassin + 1].x);
    const iOrg = line.findIndex((c) => c.kind === "org");
    if (iOrg >= 0 && line[iOrg + 1] && !line[iOrg + 1].kind) xs.modal.push(line[iOrg + 1].x);
  }
  const allX = cells.map((c) => c.x);
  const bassinX = median(anchors.filter((a) => a.kind === "bassin").map((a) => a.x)) ?? Math.max(...allX) / 2;
  const starts = {
    title: median(xs.title) ?? Math.min(...allX),
    lieu: median(xs.lieu) ?? bassinX + 40,
    modal: median(xs.modal) ?? Math.max(...allX) - 40,
  };
  const column = (c) => {
    if (c.kind) return c.kind;
    let best = "title", d = Infinity;
    for (const [k, x] of Object.entries(starts)) {
      const dist = Math.abs(c.x - x);
      if (dist < d) { d = dist; best = k; }
    }
    return best;
  };

  // Hauteur d'une ligne de texte → distance maximale entre une cellule et sa ligne d'ancrage
  const ys = [...new Set(cells.map((c) => Math.round(c.y)))].sort((a, b) => b - a);
  const gaps = ys.slice(1).map((y, i) => ys[i] - y).filter((g) => g > 3);
  const lh = median(gaps) ?? 10;
  const maxDist = lh * 2.6;

  const rows = anchors.map((a) => ({ anchor: a, cols: { title: [], lieu: [], date: [], org: [], modal: [], bassin: [] } }));
  for (const c of cells) {
    let best = null, d = Infinity;
    for (const r of rows) {
      const dist = Math.abs(c.y - r.anchor.y);
      if (dist < d) { d = dist; best = r; }
    }
    if (!best || d > maxDist) continue;
    if (c === best.anchor && c.kind !== "bassin") { best.cols.title.push(c); continue; }
    best.cols[column(c)].push(c);
  }

  // Liens (règlement...) posés sur la ligne : annotations PDF proches de la ligne d'ancrage
  for (const l of page.links) {
    const cy = (l.rect[1] + l.rect[3]) / 2, cx = (l.rect[0] + l.rect[2]) / 2;
    if (cx < starts.modal - 25) continue;
    let best = null, d = Infinity;
    for (const r of rows) {
      const dist = Math.abs(cy - r.anchor.y);
      if (dist < d) { d = dist; best = r; }
    }
    if (best && d <= maxDist && !best.link) best.link = l.url;
  }

  const text = (list) => clean([...list].sort((p, q) => q.y - p.y || p.x - q.x).map((c) => c.t).join(" "));
  return rows
    .sort((p, q) => q.anchor.y - p.anchor.y)
    .map((r) => ({
      assemblee: RE_ASSEMBLEE.test(text(r.cols.title)),
      title: text(r.cols.title),
      bassin: text(r.cols.bassin),
      lieu: text(r.cols.lieu),
      dateRaw: text(r.cols.date),
      org: text(r.cols.org),
      modal: text(r.cols.modal),
      link: r.link ?? null,
    }));
}

export async function readCalendarPdf(buffer) {
  const pages = [];
  await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const tc = await pageData.getTextContent({ normalizeWhitespace: true });
      const links = [];
      try {
        const annotations = await pageData.getAnnotations();
        for (const a of annotations) {
          const url = a.url || a.unsafeUrl;
          if (url && /^https?:\/\//i.test(url) && Array.isArray(a.rect)) links.push({ url, rect: a.rect });
        }
      } catch {
        /* pas d'annotations lisibles : on continue sans liens */
      }
      pages.push({
        items: tc.items.map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })),
        links,
      });
      return "";
    },
  });

  // Année de début de saison : « 2026 - 2027 » dans le document, sinon la saison en cours
  const all = pages.flatMap((p) => p.items.map((i) => i.s)).join(" ");
  const m = /(20\d{2})\s*-\s*(20\d{2})/.exec(all);
  const now = new Date();
  const seasonStart = m ? Number(m[1]) : now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;

  const rows = [];
  const excluded = [];
  for (const page of pages) {
    for (const r of rowsOfPage(page, seasonStart)) {
      if (r.assemblee) { excluded.push(r.title); continue; }
      const title = clean(r.title.replace(/^CLUB\s+/i, ""));
      if (!title) continue;
      const dr = parseDateRange(r.dateRaw, seasonStart);
      const org = clean(r.org).replace(/\s*\/\s*/g, " / ");
      const warnings = [];
      if (!dr) warnings.push("date non lue : à saisir");
      const aConfirmer = /a confirmer/i.test(strip(`${r.lieu} ${r.dateRaw}`));
      const lieu = prettyPlace(r.lieu.replace(/a confirmer/i, ""));
      const comment = [org, clean(r.modal)].filter(Boolean).join(" — ") + (aConfirmer ? " (à confirmer)" : "");
      rows.push({
        start_date: dr?.start ?? "",
        nb_days: dr?.nbDays ?? 1,
        title,
        location: lieu,
        pool_length: RE_BASSIN.test(r.bassin) ? Number(r.bassin.replace(/\D/g, "")) : null,
        categories: categoriesFrom(title, r.modal),
        comment,
        ffn_link: r.link,
        organisation: org,
        date_raw: r.dateRaw,
        warnings,
      });
    }
  }
  rows.sort((a, b) => (a.start_date || "9999").localeCompare(b.start_date || "9999"));
  return { rows, excluded, seasonStart, pages: pages.length };
}

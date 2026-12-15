// Fiche joueuse (PDF, une page A4) : atouts, chiffres de la saison, évolution,
// match après match, records, objectifs. Générée dans le navigateur (jsPDF).
// Ton volontairement positif : pas de classement entre joueuses, pas de rouge ;
// elle se compare à elle-même et à la moyenne de l'équipe.

import { PAL, cellTitle, legend, stackedBars, groupedBars, lineChart, vBars, donut } from "@/lib/pdfCharts";

const NAVY = [11, 27, 58];
const AMBER = [245, 158, 11];
const AMBER_D = [180, 98, 0];
const TEAL = [22, 160, 120];
const BLUE = [46, 134, 222];
const SOFT = [243, 245, 249];
const LINE = [226, 232, 240];
const MUTED = [100, 116, 139];
const TEXT = [30, 41, 59];

const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
const slug = (v) =>
  String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const titleCase = (v) => String(v || "").toLowerCase().replace(/(^|[\s-])(\S)/g, (_, a, b) => a + b.toUpperCase());
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

async function loadLogo() {
  try {
    const res = await fetch("/logo-stats.png");
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("logo"));
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// sheet = {
//   name, season, games, secTotal,
//   avg: { pts, reb, as, st, bl, to, ev20, ft },
//   atouts: [{ label, top }], forts: [txt], axes: [txt],
//   matches: [{ label, result, level, min, pts, reb, as, st, to, ev20 }],
//   records: [{ name, value, match }],
//   goals: [{ label, cur, goal, cap, ok }],
//   byCat: [{ label, n, ev, pts, reb, to }]
// }
export async function buildPlayerSheetPdf(sheet) {
  const { jsPDF } = await import("jspdf");
  const atMod = await import("jspdf-autotable");
  const autoTable = [atMod.default, atMod.default?.default, atMod.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const CW = W - 2 * M;
  const logo = await loadLogo();

  const section = (title, y) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(title, M, y);
    doc.setFillColor(...AMBER);
    doc.rect(M, y + 1.6, 10, 0.8, "F");
  };

  // ---- Bandeau
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 26, "F");
  doc.setFillColor(...AMBER);
  doc.rect(0, 26, W, 1.1, "F");
  let tx = M;
  if (logo) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, 5, 16, 16, 2.5, 2.5, "F");
    doc.addImage(logo, "PNG", M + 0.8, 5.8, 14.4, 14.4);
    tx = M + 21;
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Fiche joueuse", tx, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text(`Saison ${sheet.season || ""}`, tx, 19);
  doc.setTextColor(...AMBER);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("OLYMPIC SATHONAY", W - M, 14.5, { align: "right" });

  // ---- Nom
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text(titleCase(sheet.name), M, 41);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text(`${sheet.games} match${sheet.games > 1 ? "s" : ""} joué${sheet.games > 1 ? "s" : ""}  ·  ${mmss(sheet.secTotal)} de jeu`, M, 47);

  // ---- Atouts
  let y = 56;
  section("Ses atouts", y);
  y += 7;
  let x = M;
  if (sheet.atouts.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...TEXT);
    doc.text("Elle progresse match après match : ses atouts apparaîtront avec plus de temps de jeu.", M, y + 3);
    y += 8;
  } else {
    doc.setFontSize(9.5);
    sheet.atouts.slice(0, 5).forEach((a) => {
      doc.setFont("helvetica", "bold");
      const label = a.label;
      const w = doc.getTextWidth(label) + (a.top ? 13 : 8);
      if (x + w > W - M) return;
      if (a.top) {
        doc.setFillColor(254, 243, 199);
        doc.setDrawColor(...AMBER);
        doc.roundedRect(x, y - 1, w, 7.5, 3.7, 3.7, "FD");
        doc.setTextColor(...AMBER_D);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...LINE);
        doc.roundedRect(x, y - 1, w, 7.5, 3.7, 3.7, "FD");
        doc.setTextColor(...MUTED);
      }
      if (a.top) {
        // médaille : un point plein (la police standard des PDF n'a pas d'étoile)
        doc.setFillColor(...AMBER);
        doc.circle(x + 4.6, y + 2.75, 1.5, "F");
      }
      doc.text(label, x + (a.top ? 8.2 : 4), y + 4);
      x += w + 3;
    });
    y += 11;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...TEXT);
  const half = (CW - 6) / 2;
  const colHead = (t, cx, color) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...color);
    doc.text(t, cx, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEXT);
  };
  colHead("Points forts", M, TEAL);
  colHead("Prochains défis", M + half + 6, BLUE);
  const forts = sheet.forts.length ? sheet.forts.map((t) => `Très présente pour ${t}`) : ["Elle progresse partout, continue !"];
  const axes = sheet.axes.length ? sheet.axes.map((t) => `Un défi : ${t}`) : ["Rien d’urgent"];
  for (let i = 0; i < Math.max(forts.length, axes.length); i++) {
    if (forts[i]) doc.text(`•  ${forts[i]}`, M, y + 5 + i * 4.8);
    if (axes[i]) doc.text(`•  ${axes[i]}`, M + half + 6, y + 5 + i * 4.8);
  }
  y += 5 + Math.max(forts.length, axes.length) * 4.8 + 4;

  // ---- Chiffres
  section("Ses chiffres (moyenne par match)", y);
  y += 6;
  const tiles = [
    ["Points", f1(sheet.avg.pts)], ["Rebonds", f1(sheet.avg.reb)], ["Passes", f1(sheet.avg.as)],
    ["Interceptions", f1(sheet.avg.st)], ["Contres", f1(sheet.avg.bl)], ["Évaluation / 20 min", f1(sheet.avg.ev20)],
  ];
  const gap = 3, tw = (CW - gap * 5) / 6;
  tiles.forEach(([label, v], i) => {
    const tx0 = M + i * (tw + gap);
    doc.setFillColor(...SOFT);
    doc.roundedRect(tx0, y, tw, 19, 2.5, 2.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(...NAVY);
    doc.text(v, tx0 + tw / 2, y + 9.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED);
    doc.text(label, tx0 + tw / 2, y + 15.2, { align: "center" });
  });
  y += 19 + 8;

  // ---- Évolution (graphique) + records
  const gx = M, gw = CW * 0.58, gh = 38;
  section("Son évolution", y);
  const cy = y + 6;
  const evs = sheet.matches.slice(-8).map((m) => m.ev20);
  const labels = sheet.matches.slice(-8).map((m) => m.label.split(" ")[0]);
  const mx = Math.max(0, ...evs), mn = Math.min(0, ...evs), span = mx - mn || 1;
  const py = (v) => cy + 4 + ((mx - v) / span) * (gh - 14);
  const y0 = py(0);
  doc.setDrawColor(...LINE);
  doc.line(gx, y0, gx + gw, y0);
  const slot = gw / Math.max(evs.length, 1), bw = Math.min(14, slot - 4);
  evs.forEach((v, i) => {
    const cx = gx + slot * i + slot / 2, y1 = py(v);
    doc.setFillColor(...(v >= 0 ? TEAL : BLUE));
    doc.roundedRect(cx - bw / 2, Math.min(y0, y1), bw, Math.max(0.8, Math.abs(y0 - y1)), 1, 1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT);
    doc.text(f1(v), cx, v >= 0 ? y1 - 1.2 : y1 + 3.2, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(labels[i], cx, cy + gh - 1, { align: "center" });
  });
  if (evs.length) {
    const ya = py(sheet.avg.ev20);
    doc.setDrawColor(...AMBER);
    doc.setLineDashPattern([1.5, 1.2], 0);
    doc.line(gx, ya, gx + gw, ya);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(7);
    doc.setTextColor(...AMBER_D);
    doc.text(`moy. ${f1(sheet.avg.ev20)}`, gx + gw, ya - 1, { align: "right" });
  }
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text("Évaluation par 20 minutes de jeu", gx, cy + gh + 3);

  const rx = M + gw + 10, rw = CW - gw - 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text("Ses records", rx, y);
  doc.setFillColor(...AMBER);
  doc.rect(rx, y + 1.6, 10, 0.8, "F");
  doc.setFontSize(9);
  sheet.records.slice(0, 4).forEach((r, i) => {
    const ry = cy + 4 + i * 8.5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEXT);
    doc.text(r.name, rx, ry);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NAVY);
    doc.text(String(r.value), rx + rw, ry, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(r.match, rx, ry + 3.6);
    doc.setFontSize(9);
  });
  y += 6 + gh + 9;

  // ---- Match après match
  section("Match après match", y);
  const rows = sheet.matches.slice(-8);
  autoTable(doc, {
    startY: y + 4,
    margin: { left: M, right: M },
    head: [["Match", "Résultat", "Niveau adverse", "Min", "Pts", "Reb", "Pas", "Int", "BP", "Éval/20"]],
    body: rows.map((m) => [m.label, m.result, m.level || "–", String(m.min), String(m.pts), String(m.reb), String(m.as), String(m.st), String(m.to), f1(m.ev20)]),
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.4, textColor: TEXT, halign: "center", lineColor: LINE },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: SOFT },
    columnStyles: { 0: { halign: "left", cellWidth: 52, overflow: "ellipsize" }, 2: { cellWidth: 28, overflow: "ellipsize" }, 9: { fontStyle: "bold", textColor: TEAL } },
  });
  y = doc.lastAutoTable.finalY + 8;

  // ---- Objectifs + niveau adverse
  section("Ses pistes d’objectifs", y);
  const gwid = sheet.byCat.length ? CW * 0.55 : CW;
  let gy = y + 8;
  sheet.goals.forEach((g) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...TEXT);
    doc.text(g.label, M, gy);
    doc.setTextColor(...MUTED);
    doc.text(`${f1(g.cur)}  ·  objectif : ${g.cap ? "au plus" : "au moins"} ${g.goal}${g.ok ? "  (atteint)" : ""}`, M + gwid - 4, gy, { align: "right" });
    doc.setFillColor(...SOFT);
    doc.roundedRect(M, gy + 1.5, gwid - 4, 2.6, 1.3, 1.3, "F");
    const fill = Math.max(0.03, Math.min(1, g.cap ? g.goal / Math.max(g.cur, 0.1) : g.cur / Math.max(g.goal, 0.1)));
    doc.setFillColor(...(g.ok ? TEAL : BLUE));
    doc.roundedRect(M, gy + 1.5, (gwid - 4) * fill, 2.6, 1.3, 1.3, "F");
    gy += 9.5;
  });
  if (sheet.byCat.length) {
    const bx = M + gwid + 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text("Selon l’adversaire", bx, y);
    doc.setFillColor(...AMBER);
    doc.rect(bx, y + 1.6, 10, 0.8, "F");
    autoTable(doc, {
      startY: y + 4,
      margin: { left: bx, right: M },
      head: [["", "Éval/20", "Pts", "Reb"]],
      body: sheet.byCat.map((c) => [`${c.label} (${c.n})`, f1(c.ev), f1(c.pts), f1(c.reb)]),
      theme: "plain",
      styles: { font: "helvetica", fontSize: 7.6, cellPadding: 1.1, textColor: TEXT, halign: "center" },
      headStyles: { textColor: MUTED, fontStyle: "bold" },
      columnStyles: { 0: { halign: "left", cellWidth: 26 } },
    });
  }
  y = Math.max(gy, sheet.byCat.length ? doc.lastAutoTable.finalY : 0) + 2;

  // ---- À fixer avec la coach
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text("Mon objectif avec la coach :", M, y + 3);
  doc.setDrawColor(...LINE);
  doc.line(M + 48, y + 3.4, W - M, y + 3.4);
  doc.line(M, y + 10, W - M, y + 10);

  // ---- Page 2 : le détail, match après match
  if (sheet.perMatch && sheet.perMatch.labels.length) {
    const pm = sheet.perMatch;
    doc.addPage();
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, W, 14, "F");
    doc.setFillColor(...AMBER);
    doc.rect(0, 14, W, 0.9, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(`Fiche joueuse - ${titleCase(sheet.name)}`, M, 9);
    doc.setTextColor(...AMBER);
    doc.text("OLYMPIC SATHONAY", W - M, 9, { align: "right" });
    section("Son détail, match après match", 26);
    const cw = (CW - 8) / 2, ch = 44;
    const sh = sheet.shots || { p2a: 0, p3a: 0, fa: 0 };
    const shotTotal = sh.p2a + sh.p3a + sh.fa;
    const cells = [
      ["Rebonds par match", (b) => stackedBars(doc, b, pm.labels, [{ color: [15, 118, 110], vals: pm.rd }, { color: [45, 212, 191], vals: pm.ro }]),
        [{ label: "Défensifs", color: [15, 118, 110] }, { label: "Offensifs", color: [45, 212, 191] }]],
      ["Réussite aux tirs (%)", (b) => lineChart(doc, b, pm.labels, [{ color: PAL.blue, vals: pm.tir }, { color: PAL.teal, vals: pm.lf }], { max: 100 }),
        [{ label: "Tirs", color: PAL.blue }, { label: "Lancers francs", color: PAL.teal }]],
      ["Activité défensive", (b) => groupedBars(doc, b, pm.labels, [{ color: PAL.purple, vals: pm.st }, { color: PAL.blue, vals: pm.bl }]),
        [{ label: "Interceptions", color: PAL.purple }, { label: "Contres", color: PAL.blue }]],
      ["Duel physique", (b) => lineChart(doc, b, pm.labels, [{ color: PAL.blue, vals: pm.fd }, { color: PAL.amber, vals: pm.f }]),
        [{ label: "Fautes subies", color: PAL.blue }, { label: "Fautes commises", color: PAL.amber }]],
      ["Évaluation par match", (b) => vBars(doc, b, pm.labels, pm.ev, { colorFn: (v) => (v >= 0 ? PAL.teal : PAL.blue), line: pm.ev.reduce((a, c) => a + c, 0) / pm.ev.length }),
        [{ label: "Trait : sa moyenne", color: PAL.amber }]],
      ["Sélection de tirs (tentés)", (b) => {
        donut(doc, b.x + 20, b.y + b.h / 2, 17, [{ value: sh.p2a, color: PAL.blue }, { value: sh.p3a, color: PAL.purple }, { value: sh.fa, color: PAL.amber }]);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        [["Tirs à 2 points", sh.p2a, PAL.blue], ["Tirs à 3 points", sh.p3a, PAL.purple], ["Lancers francs", sh.fa, PAL.amber]].forEach(([l, v, c], i) => {
          const ty = b.y + b.h / 2 - 8 + i * 8;
          doc.setFillColor(...c);
          doc.rect(b.x + 44, ty - 2.4, 2.6, 2.6, "F");
          doc.setTextColor(...TEXT);
          doc.text(`${l} : ${v}${shotTotal ? ` (${Math.round((v * 100) / shotTotal)} %)` : ""}`, b.x + 48.5, ty);
        });
      }, []],
    ];
    let cy2 = 36;
    for (let r = 0; r < cells.length; r += 2) {
      [0, 1].forEach((k) => {
        const c = cells[r + k];
        if (!c) return;
        const x = M + k * (cw + 8);
        cellTitle(doc, x, cy2, c[0]);
        c[1]({ x, y: cy2 + 5, w: cw, h: ch });
        legend(doc, x, cy2 + ch + 9, c[2]);
      });
      cy2 += ch + 20;
    }
  }

  // ---- Pied de page (toutes les pages)
  const generated = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Olympic Sathonay · Chaque match est une occasion de progresser", M, H - 7.5);
    doc.text(`Édité le ${generated}  ·  Page ${i} / ${pages}`, W - M, H - 7.5, { align: "right" });
  }

  return { blob: doc.output("blob"), fileName: `Fiche-${slug(sheet.name)}-${slug(sheet.season) || "saison"}.pdf` };
}

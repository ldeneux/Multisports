// Bilan d'équipe (PDF A4, 1 à 2 pages) : bilan, résultats avec niveau de
// l'adversaire, ce qui fait gagner, attaque/défense par quart-temps, victoires
// vs défaites, fautes → lancers francs, fiabilité des données.
// Généré dans le navigateur (jsPDF). Même charte que la fiche joueuse.

import { PAL, cellTitle, legend, stackedBars, groupedBars, lineChart, vBars, radar } from "@/lib/pdfCharts";

const NAVY = [11, 27, 58];
const AMBER = [245, 158, 11];
const AMBER_D = [180, 98, 0];
const TEAL = [22, 160, 120];
const BLUE = [46, 134, 222];
const CORAL = [242, 112, 107];
const SOFT = [243, 245, 249];
const LINE = [226, 232, 240];
const MUTED = [100, 116, 139];
const TEXT = [30, 41, 59];

const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
const slug = (v) =>
  String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");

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

// team = {
//   team, season, kpis: [[valeur, libellé] x4],
//   results: [{ date, opp, level, cat, us, them, to, st }],
//   messages: [texte], quarters: { labels, us[], them[] } | null,
//   heat: { labels, rows: [{ label, cells: [écart|null] }] } | null,
//   winLoss: [{ label, w, l }] | null, levelCats: [{ label, n, record, avg }] | null,
//   fouls: { fd, fa, fm, pct } | null, reliability: [{ label, issues[] }]
// }
export async function buildTeamSheetPdf(team) {
  const { jsPDF } = await import("jspdf");
  const atMod = await import("jspdf-autotable");
  const autoTable = [atMod.default, atMod.default?.default, atMod.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const CW = W - 2 * M;
  const logo = await loadLogo();
  const BOTTOM = H - 16;
  let y = 0;

  const ensure = (h) => {
    if (y + h > BOTTOM) {
      doc.addPage();
      y = 18;
    }
  };
  const section = (title) => {
    ensure(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(title, M, y);
    doc.setFillColor(...AMBER);
    doc.rect(M, y + 1.6, 10, 0.8, "F");
    y += 6;
  };
  const tableDefaults = {
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.4, textColor: TEXT, halign: "center", lineColor: LINE },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: SOFT },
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
  doc.text("Bilan d’équipe", tx, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text(`Saison ${team.season || ""}`, tx, 19);
  doc.setTextColor(...AMBER);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("OLYMPIC SATHONAY", W - M, 14.5, { align: "right" });

  // ---- Titre + chiffres clés
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(team.team || "Notre équipe", M, 40);
  y = 47;
  const gap = 3, tw = (CW - gap * 3) / 4;
  team.kpis.forEach(([v, l], i) => {
    const x0 = M + i * (tw + gap);
    doc.setFillColor(...SOFT);
    doc.roundedRect(x0, y, tw, 18, 2.5, 2.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(...NAVY);
    doc.text(String(v), x0 + tw / 2, y + 8.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED);
    doc.text(l, x0 + tw / 2, y + 14, { align: "center" });
  });
  y += 18 + 9;

  // ---- Résultats
  section("Les résultats");
  autoTable(doc, {
    ...tableDefaults,
    startY: y,
    margin: { left: M, right: M },
    head: [["Date", "Adversaire", "Niveau", "Profil", "Score", "Écart", "BP", "Int"]],
    body: team.results.map((r) => [
      r.date, r.opp, r.level || "–", r.cat || "–", `${r.us}-${r.them}`,
      `${r.us - r.them > 0 ? "+" : ""}${r.us - r.them}`, r.to ?? "–", r.st ?? "–",
    ]),
    columnStyles: {
      0: { cellWidth: 14 }, 1: { halign: "left", overflow: "ellipsize", cellWidth: 62 },
      2: { cellWidth: 26, overflow: "ellipsize" }, 3: { cellWidth: 24 }, 4: { fontStyle: "bold" },
    },
    didParseCell: (d) => {
      if (d.section !== "body" || d.column.index !== 5) return;
      const v = Number(String(d.cell.raw).replace("+", ""));
      d.cell.styles.textColor = v >= 0 ? TEAL : BLUE;
      d.cell.styles.fontStyle = "bold";
    },
  });
  y = doc.lastAutoTable.finalY + 8;

  // ---- Ce qui fait gagner
  if (team.messages.length) {
    section("Ce qui fait gagner l’équipe");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...TEXT);
    team.messages.forEach((m) => {
      const lines = doc.splitTextToSize(m, CW - 5);
      ensure(lines.length * 4.3 + 2);
      doc.text("•", M, y);
      doc.text(lines, M + 4, y);
      y += lines.length * 4.3 + 1.5;
    });
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text("Sur un petit nombre de matchs, ce sont des pistes de travail, pas des règles.", M, y + 1);
    y += 8;
  }

  // ---- Attaque/défense par quart-temps + écart
  if (team.quarters || team.heat) {
    ensure(52);
    const topY = y;
    const half = (CW - 8) / 2;
    if (team.quarters) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...NAVY);
      doc.text("Attaque et défense par quart-temps", M, y);
      doc.setFillColor(...AMBER);
      doc.rect(M, y + 1.6, 10, 0.8, "F");
      const q = team.quarters, ch = 34, cy = y + 6;
      const mx = Math.max(1, ...q.us, ...q.them), slot = half / q.labels.length, bw = Math.min(9, slot / 2 - 1.5);
      q.labels.forEach((lab, i) => {
        const cx = M + slot * i + slot / 2;
        [[q.us[i], cx - bw - 0.6, TEAL], [q.them[i], cx + 0.6, CORAL]].forEach(([v, x0, c]) => {
          const h = (v / mx) * (ch - 10);
          doc.setFillColor(...c);
          doc.roundedRect(x0, cy + ch - 6 - h, bw, Math.max(0.8, h), 0.8, 0.8, "F");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
          doc.setTextColor(...TEXT);
          doc.text(f1(v), x0 + bw / 2, cy + ch - 7 - h, { align: "center" });
        });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text(lab, cx, cy + ch - 1.5, { align: "center" });
      });
      doc.setFontSize(7.5);
      doc.setFillColor(...TEAL);
      doc.rect(M, cy + ch + 1.5, 2.5, 2.5, "F");
      doc.text("Marqués", M + 4, cy + ch + 3.6);
      doc.setFillColor(...CORAL);
      doc.rect(M + 22, cy + ch + 1.5, 2.5, 2.5, "F");
      doc.text("Encaissés", M + 26, cy + ch + 3.6);
    }
    if (team.heat) {
      const hx = M + half + 8;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...NAVY);
      doc.text("Écart par quart-temps", hx, topY);
      doc.setFillColor(...AMBER);
      doc.rect(hx, topY + 1.6, 10, 0.8, "F");
      autoTable(doc, {
        ...tableDefaults,
        startY: topY + 5,
        margin: { left: hx, right: M },
        head: [["", ...team.heat.labels]],
        body: team.heat.rows.map((r) => [r.label, ...r.cells.map((c) => (c == null ? "–" : `${c > 0 ? "+" : ""}${c}`))]),
        alternateRowStyles: {},
        styles: { ...tableDefaults.styles, fontSize: 7.8, cellPadding: 1.3 },
        columnStyles: { 0: { halign: "left", cellWidth: 14 } },
        didParseCell: (d) => {
          if (d.section !== "body" || d.column.index === 0) return;
          const c = team.heat.rows[d.row.index].cells[d.column.index - 1];
          if (c == null) return;
          d.cell.styles.fillColor = c >= 0 ? [190, 238, 222] : [200, 220, 245];
        },
      });
      y = Math.max(topY + 50, doc.lastAutoTable.finalY + 4);
    } else {
      y = topY + 50;
    }
  }

  // ---- Victoires vs défaites
  if (team.winLoss) {
    section("Ce qui change quand on gagne");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      margin: { left: M, right: M + CW * 0.4 },
      head: [["Indicateur (moyenne par match)", "Victoires", "Défaites"]],
      body: team.winLoss.map((r) => [r.label, r.w, r.l]),
      columnStyles: { 0: { halign: "left" }, 1: { fontStyle: "bold", textColor: TEAL }, 2: { fontStyle: "bold", textColor: AMBER_D } },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ---- Niveau des adversaires
  if (team.levelCats) {
    section("Niveau des adversaires");
    const tw3 = (CW - 6) / 3;
    team.levelCats.forEach((c, i) => {
      const x0 = M + i * (tw3 + 3);
      doc.setFillColor(...SOFT);
      doc.roundedRect(x0, y, tw3, 17, 2.5, 2.5, "F");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(c.label, x0 + 4, y + 5.5);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12.5);
      doc.setTextColor(...NAVY);
      doc.text(c.record, x0 + 4, y + 11.5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(c.n ? `écart moyen ${c.avg} · ${c.n} match${c.n > 1 ? "s" : ""}` : "aucun match", x0 + 4, y + 15.2);
    });
    y += 17 + 4;
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text("Niveau = compétition + rang dans la poule : un milieu de division 1 compte plus qu’un haut de division 2.", M, y);
    y += 8;
  }

  // ---- Fautes aux points
  if (team.fouls) {
    section("Des fautes aux points");
    const items = [[team.fouls.fd, "fautes subies"], [team.fouls.fa, "lancers francs tentés"], [`${team.fouls.fm} (${team.fouls.pct} %)`, "lancers francs réussis"]];
    const w3 = (CW - 6) / 3;
    items.forEach(([v, l], i) => {
      const x0 = M + i * (w3 + 3);
      doc.setFillColor(...SOFT);
      doc.roundedRect(x0, y, w3, 14, 2.5, 2.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...NAVY);
      doc.text(String(v), x0 + w3 / 2, y + 6.3, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(l, x0 + w3 / 2, y + 11, { align: "center" });
    });
    y += 14 + 4;
    doc.setFontSize(8);
    doc.setTextColor(...TEXT);
    doc.text(`${team.fouls.fa - team.fouls.fm} points possibles encore à aller chercher sur la ligne.`, M, y);
    y += 8;
  }

  // ---- Détail match après match (graphiques)
  if (team.perMatch && team.perMatch.labels.length) {
    const pm = team.perMatch;
    ensure(20);
    section("Le détail, match après match");
    const cw = (CW - 8) / 2, ch = 38;
    const cells = [
      ["Origine des points", (b) => stackedBars(doc, b, pm.labels, [{ color: PAL.blue, vals: pm.p2 }, { color: PAL.purple, vals: pm.p3 }, { color: PAL.amber, vals: pm.lf }]),
        [{ label: "2 points", color: PAL.blue }, { label: "3 points", color: PAL.purple }, { label: "Lancers francs", color: PAL.amber }]],
      ["Domination au rebond", (b) => stackedBars(doc, b, pm.labels, [{ color: [15, 118, 110], vals: pm.rd }, { color: [45, 212, 191], vals: pm.ro }]),
        [{ label: "Défensifs", color: [15, 118, 110] }, { label: "Offensifs", color: [45, 212, 191] }]],
      ["Pression défensive", (b) => lineChart(doc, b, pm.labels, [{ color: PAL.purple, vals: pm.st }, { color: PAL.blue, vals: pm.bl }]),
        [{ label: "Interceptions", color: PAL.purple }, { label: "Contres", color: PAL.blue }]],
      ["Agressivité et discipline", (b) => groupedBars(doc, b, pm.labels, [{ color: PAL.blue, vals: pm.fd }, { color: PAL.amber, vals: pm.f }]),
        [{ label: "Fautes subies", color: PAL.blue }, { label: "Fautes commises", color: PAL.amber }]],
      ["Évaluation collective", (b) => vBars(doc, b, pm.labels, pm.ev, { colorFn: (v) => (v >= 0 ? PAL.teal : PAL.blue) }), []],
    ];
    if (team.radar) {
      cells.push(["Profil : victoires vs défaites", (b) => radar(doc, b.x + b.w / 2, b.y + b.h / 2, 15, team.radar.axes, [{ color: PAL.teal, vals: team.radar.w }, { color: PAL.amber, vals: team.radar.l }]),
        [{ label: "Victoires", color: PAL.teal }, { label: "Défaites", color: PAL.amber }]]);
    }
    for (let r = 0; r < cells.length; r += 2) {
      ensure(ch + 17);
      [0, 1].forEach((k) => {
        const c = cells[r + k];
        if (!c) return;
        const x = M + k * (cw + 8);
        cellTitle(doc, x, y, c[0]);
        c[1]({ x, y: y + 5, w: cw, h: ch });
        legend(doc, x, y + ch + 9, c[2]);
      });
      y += ch + 13;
    }
  }

  // ---- Fiabilité
  if (team.reliability.some((r) => r.issues.length)) {
    section("Données à vérifier");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.3);
    doc.setTextColor(...TEXT);
    team.reliability.filter((r) => r.issues.length).forEach((r) => {
      const lines = doc.splitTextToSize(`${r.label} : ${r.issues.join(" ; ")}`, CW - 5);
      ensure(lines.length * 4 + 2);
      doc.text("•", M, y);
      doc.text(lines, M + 4, y);
      y += lines.length * 4 + 1;
    });
  }

  // ---- Pied de page (toutes les pages)
  const pages = doc.getNumberOfPages();
  const generated = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Olympic Sathonay · Bilan d’équipe", M, H - 7.5);
    doc.text(`Édité le ${generated}  ·  Page ${i} / ${pages}`, W - M, H - 7.5, { align: "right" });
  }

  return { blob: doc.output("blob"), fileName: `Bilan-equipe-${slug(team.team) || "equipe"}-${slug(team.season) || "saison"}.pdf` };
}

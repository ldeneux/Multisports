// Petits graphiques dessinés directement dans un PDF jsPDF (barres empilées /
// groupées / simples, courbes, anneau, radar). Partagé par le bilan d'équipe et
// la fiche joueuse. Chaque fonction dessine dans la boîte { x, y, w, h } (mm).
// Police standard du PDF : pas de caractères spéciaux (flèches, étoiles...).

export const PAL = {
  teal: [22, 160, 120], blue: [46, 134, 222], amber: [245, 158, 11], coral: [242, 112, 107],
  purple: [124, 58, 237], navy: [11, 27, 58], text: [30, 41, 59], muted: [100, 116, 139], line: [226, 232, 240], soft: [243, 245, 249],
};

const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");

export function cellTitle(doc, x, y, title) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...PAL.navy);
  doc.text(title, x, y);
  doc.setFillColor(...PAL.amber);
  doc.rect(x, y + 1.4, 8, 0.7, "F");
}

export function legend(doc, x, y, items) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  let cx = x;
  items.forEach((it) => {
    doc.setFillColor(...it.color);
    doc.rect(cx, y - 2.2, 2.4, 2.4, "F");
    doc.setTextColor(...PAL.muted);
    doc.text(it.label, cx + 3.4, y);
    cx += 3.4 + doc.getTextWidth(it.label) + 4;
  });
}

function xLabels(doc, box, labels) {
  const slot = box.w / Math.max(labels.length, 1);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...PAL.muted);
  labels.forEach((l, i) => doc.text(String(l), box.x + slot * i + slot / 2, box.y + box.h, { align: "center" }));
  return slot;
}

function valueLabel(doc, v, x, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...PAL.text);
  doc.text(f1(v), x, y, { align: "center" });
}

// Barres empilées : series = [{ color, vals[] }] (valeurs positives)
export function stackedBars(doc, box, labels, series) {
  const slot = xLabels(doc, box, labels);
  const top = 4, bottom = 5, ch = box.h - top - bottom, base = box.y + box.h - bottom;
  const totals = labels.map((_, i) => series.reduce((s, se) => s + (se.vals[i] || 0), 0));
  const mx = Math.max(1, ...totals), bw = Math.min(10, slot - 3);
  doc.setDrawColor(...PAL.line);
  doc.line(box.x, base, box.x + box.w, base);
  labels.forEach((_, i) => {
    const cx = box.x + slot * i + slot / 2;
    let y0 = base;
    series.forEach((se) => {
      const h = ((se.vals[i] || 0) / mx) * ch;
      if (h <= 0) return;
      doc.setFillColor(...se.color);
      doc.rect(cx - bw / 2, y0 - h, bw, h, "F");
      y0 -= h;
    });
    if (totals[i] > 0) valueLabel(doc, totals[i], cx, y0 - 1);
  });
}

// Barres groupées : series = [{ color, vals[] }]
export function groupedBars(doc, box, labels, series) {
  const slot = xLabels(doc, box, labels);
  const top = 4, bottom = 5, ch = box.h - top - bottom, base = box.y + box.h - bottom;
  const mx = Math.max(1, ...series.flatMap((s) => s.vals.map((v) => v || 0)));
  const bw = Math.min(7, (slot - 3) / series.length);
  doc.setDrawColor(...PAL.line);
  doc.line(box.x, base, box.x + box.w, base);
  labels.forEach((_, i) => {
    const start = box.x + slot * i + slot / 2 - (bw * series.length) / 2;
    series.forEach((se, k) => {
      const v = se.vals[i] || 0, h = (v / mx) * ch;
      doc.setFillColor(...se.color);
      doc.rect(start + k * bw, base - h, bw - 0.4, Math.max(0.3, h), "F");
      valueLabel(doc, v, start + k * bw + (bw - 0.4) / 2, base - h - 1);
    });
  });
}

// Barres simples avec valeurs négatives possibles, trait de moyenne optionnel
export function vBars(doc, box, labels, vals, { colorFn, line } = {}) {
  const slot = xLabels(doc, box, labels);
  const top = 5, bottom = 5, ch = box.h - top - bottom;
  const mx = Math.max(0, ...vals), mn = Math.min(0, ...vals), span = mx - mn || 1;
  const yv = (v) => box.y + top + ((mx - v) / span) * ch, y0 = yv(0), bw = Math.min(10, slot - 3);
  doc.setDrawColor(...PAL.line);
  doc.line(box.x, y0, box.x + box.w, y0);
  vals.forEach((v, i) => {
    const cx = box.x + slot * i + slot / 2, y1 = yv(v);
    doc.setFillColor(...(colorFn ? colorFn(v) : PAL.blue));
    doc.rect(cx - bw / 2, Math.min(y0, y1), bw, Math.max(0.5, Math.abs(y0 - y1)), "F");
    valueLabel(doc, v, cx, v >= 0 ? y1 - 1 : y1 + 3);
  });
  if (line != null) {
    doc.setDrawColor(...PAL.amber);
    doc.setLineDashPattern([1.2, 1], 0);
    doc.line(box.x, yv(line), box.x + box.w, yv(line));
    doc.setLineDashPattern([], 0);
  }
}

// Courbes : series = [{ color, vals[] (null = trou) }]
export function lineChart(doc, box, labels, series, { max } = {}) {
  const slot = xLabels(doc, box, labels);
  const top = 4, bottom = 5, ch = box.h - top - bottom, base = box.y + box.h - bottom;
  const mx = max ?? Math.max(1, ...series.flatMap((s) => s.vals.filter((v) => v != null)));
  doc.setDrawColor(...PAL.line);
  doc.line(box.x, base, box.x + box.w, base);
  doc.line(box.x, base - ch, box.x + box.w, base - ch);
  doc.setFontSize(6);
  doc.setTextColor(...PAL.muted);
  doc.text(f1(mx), box.x, base - ch - 0.8);
  series.forEach((se) => {
    let prev = null;
    doc.setDrawColor(...se.color);
    doc.setLineWidth(0.5);
    se.vals.forEach((v, i) => {
      if (v == null) { prev = null; return; }
      const x = box.x + slot * i + slot / 2, y = base - (v / mx) * ch;
      if (prev) doc.line(prev[0], prev[1], x, y);
      prev = [x, y];
    });
    se.vals.forEach((v, i) => {
      if (v == null) return;
      const x = box.x + slot * i + slot / 2, y = base - (v / mx) * ch;
      // la couleur de remplissage est partagée avec celle du texte : à reposer avant chaque point
      doc.setFillColor(...se.color);
      doc.circle(x, y, 0.9, "F");
      valueLabel(doc, v, x, y - 1.6);
    });
  });
  doc.setLineWidth(0.2);
}

function poly(doc, pts, style) {
  const rel = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
  doc.lines(rel, pts[0][0], pts[0][1], [1, 1], style, true);
}

// Anneau : parts = [{ value, color }]
export function donut(doc, cx, cy, r, parts) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return;
  let a0 = -Math.PI / 2;
  parts.forEach((p) => {
    if (p.value <= 0) return;
    const a1 = a0 + (p.value / total) * 2 * Math.PI, steps = Math.max(4, Math.ceil((a1 - a0) / 0.12));
    const pts = [[cx, cy]];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    doc.setFillColor(...p.color);
    poly(doc, pts, "F");
    a0 = a1;
  });
  doc.setFillColor(255, 255, 255);
  doc.circle(cx, cy, r * 0.55, "F");
}

// Radar : axes = [libellés], series = [{ color, vals[0..1] }]
export function radar(doc, cx, cy, r, axes, series) {
  const n = axes.length;
  const pt = (i, k) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  };
  doc.setDrawColor(...PAL.line);
  doc.setLineWidth(0.2);
  [0.33, 0.66, 1].forEach((k) => poly(doc, axes.map((_, i) => pt(i, k)), "S"));
  axes.forEach((_, i) => doc.line(cx, cy, ...pt(i, 1)));
  series.forEach((se) => {
    const pts = se.vals.map((v, i) => pt(i, Math.max(0.04, Math.min(1, v))));
    doc.setFillColor(...se.color);
    doc.setGState(new doc.GState({ opacity: 0.22 }));
    poly(doc, pts, "F");
    doc.setGState(new doc.GState({ opacity: 1 }));
    doc.setDrawColor(...se.color);
    doc.setLineWidth(0.5);
    poly(doc, pts, "S");
    doc.setLineWidth(0.2);
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(...PAL.text);
  axes.forEach((l, i) => {
    const [x, y] = pt(i, 1.2);
    doc.text(l, x, y + 1, { align: Math.abs(x - cx) < 1 ? "center" : x > cx ? "left" : "right" });
  });
}

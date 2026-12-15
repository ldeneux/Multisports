"use client";

// Graphiques SVG supplémentaires du tableau de bord Statistiques (barres empilées,
// courbes, anneau, radar). Largeur plafonnée comme les autres graphiques.

const INK = "#16213A";
const MUT = "#6B7488";
const GRID = "#E5E9F0";
const f1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");

function Legend({ items }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/60">
      {items.map((it) => (
        <span key={it.label}><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />{it.label}</span>
      ))}
    </div>
  );
}

// series = [{ name, color, vals[] }] — valeurs positives empilées
export function StackedBars({ labels, series }) {
  const W = 320, H = 160, T = 16, B = 26;
  const totals = labels.map((_, i) => series.reduce((s, se) => s + (se.vals[i] || 0), 0));
  const mx = Math.max(1, ...totals), g = W / labels.length, bw = Math.min(40, g - 10);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[400px]" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        <line x1="0" x2={W} y1={H - B} y2={H - B} stroke={GRID} />
        {labels.map((l, i) => {
          const cx = g * i + g / 2;
          let y0 = H - B;
          return (
            <g key={i}>
              {series.map((se) => {
                const h = ((se.vals[i] || 0) / mx) * (H - T - B);
                if (h <= 0) return null;
                y0 -= h;
                return <rect key={se.name} x={cx - bw / 2} y={y0} width={bw} height={h} fill={se.color}><title>{`${se.name} : ${f1(se.vals[i])}`}</title></rect>;
              })}
              {totals[i] > 0 && <text x={cx} y={y0 - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={INK}>{f1(totals[i])}</text>}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill={MUT}>{l}</text>
            </g>
          );
        })}
      </svg>
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

// series = [{ name, color, vals[] (null = pas de donnée) }]
export function Lines({ labels, series, max, suffix = "" }) {
  const W = 320, H = 160, T = 16, B = 26, L = 8;
  const mx = max ?? Math.max(1, ...series.flatMap((s) => s.vals.filter((v) => v != null)));
  const g = (W - L) / labels.length;
  const x = (i) => L + g * i + g / 2, y = (v) => H - B - (v / mx) * (H - T - B);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[400px]" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        <line x1={L} x2={W} y1={H - B} y2={H - B} stroke={GRID} />
        <line x1={L} x2={W} y1={y(mx)} y2={y(mx)} stroke={GRID} strokeDasharray="3 3" />
        <text x={W} y={y(mx) - 3} textAnchor="end" fontSize="9" fill={MUT}>{f1(mx)}{suffix}</text>
        {series.map((se) => {
          const segs = [];
          let cur = [];
          se.vals.forEach((v, i) => {
            if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(i), y(v)]);
          });
          if (cur.length) segs.push(cur);
          return (
            <g key={se.name}>
              {segs.map((s, k) => s.length > 1 && <polyline key={k} points={s.map((p) => p.join(",")).join(" ")} fill="none" stroke={se.color} strokeWidth="2.5" />)}
              {se.vals.map((v, i) => v != null && (
                <g key={i}>
                  <circle cx={x(i)} cy={y(v)} r="3.5" fill={se.color}><title>{`${se.name} : ${f1(v)}${suffix}`}</title></circle>
                  <text x={x(i)} y={y(v) - 7} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={INK}>{f1(v)}</text>
                </g>
              ))}
            </g>
          );
        })}
        {labels.map((l, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9.5" fill={MUT}>{l}</text>)}
      </svg>
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

// parts = [{ label, value, color }]
export function Donut({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const R = 60, r = 34, cx = 80, cy = 70;
  let a0 = -Math.PI / 2;
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <svg viewBox="0 0 160 140" className="w-36" role="img" aria-label="Répartition des tirs tentés">
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => {
          const a1 = a0 + (p.value / total) * 2 * Math.PI;
          const big = a1 - a0 > Math.PI ? 1 : 0;
          const full = p.value === total;
          const pt = (a, rad) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
          const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1 - (full ? 0.001 : 0), R), [x2, y2] = pt(a1 - (full ? 0.001 : 0), r), [x3, y3] = pt(a0, r);
          const d = `M${x0},${y0} A${R},${R} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${big} 0 ${x3},${y3} Z`;
          a0 = a1;
          return <path key={p.label} d={d} fill={p.color}><title>{`${p.label} : ${p.value}`}</title></path>;
        })}
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="14" fontWeight="700" fill={INK}>{total}</text>
      </svg>
      <ul className="space-y-1 text-xs text-ink/70">
        {parts.map((p) => (
          <li key={p.label}><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />{p.label} : <b className="text-navy">{p.value}</b>{total > 0 && ` (${Math.round((p.value * 100) / total)} %)`}</li>
        ))}
      </ul>
    </div>
  );
}

// axes = [libellés], series = [{ name, color, vals[0..1] }]
export function Radar({ axes, series }) {
  const cx = 120, cy = 100, r = 70, n = axes.length;
  const pt = (i, k) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; };
  const poly = (f) => axes.map((_, i) => pt(i, f(i)).join(",")).join(" ");
  return (
    <div>
      <svg viewBox="0 0 240 200" className="mx-auto w-full max-w-[320px]" role="img" aria-label="Profil comparé">
        {[0.33, 0.66, 1].map((k) => <polygon key={k} points={poly(() => k)} fill="none" stroke={GRID} />)}
        {axes.map((_, i) => <line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke={GRID} />)}
        {series.map((se) => (
          <polygon key={se.name} points={poly((i) => Math.max(0.04, Math.min(1, se.vals[i])))} fill={se.color} fillOpacity=".22" stroke={se.color} strokeWidth="2" />
        ))}
        {axes.map((l, i) => {
          const [x, y] = pt(i, 1.2);
          return <text key={l} x={x} y={y + 3} textAnchor={Math.abs(x - cx) < 2 ? "middle" : x > cx ? "start" : "end"} fontSize="9.5" fill={MUT}>{l}</text>;
        })}
      </svg>
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

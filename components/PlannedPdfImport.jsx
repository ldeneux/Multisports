"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  readPlannedCalendarPdf,
  importPlannedCompetitions,
} from "@/app/(protected)/natation/actions";

// Import du calendrier prévisionnel depuis un PDF (comité, ligue...) : on colle le lien, l'appli lit le
// tableau, affiche les compétitions avec les mêmes champs que le calendrier prévisionnel, et on coche
// celles à importer. Tous les champs restent modifiables avant l'import (une date mal lue se corrige ici).

const STORAGE_KEY = "natation-calendrier-pdf-url";
const inputCls = "rounded-lg border border-ink/15 bg-white px-2 py-1";

export default function PlannedPdfImport({ participantSportId }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [rows, setRows] = useState(null);
  const [excluded, setExcluded] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [org, setOrg] = useState("");
  const [hideDup, setHideDup] = useState(true);

  useEffect(() => {
    try {
      setUrl(window.localStorage.getItem(STORAGE_KEY) ?? "");
    } catch {
      /* stockage indisponible : on garde le champ vide */
    }
  }, []);

  async function read(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    setRows(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, url.trim());
    } catch {
      /* sans importance */
    }
    const res = await readPlannedCalendarPdf(url, participantSportId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setExcluded(res.excluded ?? []);
    setRows(
      res.rows.map((r, i) => ({
        ...r,
        key: i,
        start_time: "",
        selected: !r.duplicate && !!r.start_date,
      }))
    );
  }

  const orgs = useMemo(() => [...new Set((rows ?? []).map((r) => r.organisation).filter(Boolean))], [rows]);
  const visible = useMemo(
    () => (rows ?? []).filter((r) => (!org || r.organisation === org) && !(hideDup && r.duplicate)),
    [rows, org, hideDup]
  );
  const selectedCount = (rows ?? []).filter((r) => r.selected).length;

  const patch = (key, changes) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const setAll = (value) =>
    setRows((list) => list.map((r) => (visible.some((v) => v.key === r.key) ? { ...r, selected: value && !!r.start_date } : r)));

  async function doImport() {
    setBusy(true);
    setError("");
    setInfo("");
    const chosen = rows.filter((r) => r.selected);
    const res = await importPlannedCompetitions(participantSportId, chosen);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setInfo(`${res.count} compétition${res.count > 1 ? "s" : ""} ajoutée${res.count > 1 ? "s" : ""} au calendrier prévisionnel.`);
    setRows((list) => list.map((r) => (r.selected ? { ...r, duplicate: true, selected: false } : r)));
    router.refresh();
  }

  return (
    <div className="border-t border-ink/5 px-4 py-3">
      <details open={rows != null} className="rounded-lg bg-sand/60 p-3">
        <summary className="cursor-pointer text-xs font-semibold text-navy">Importer depuis un calendrier PDF</summary>

        <form onSubmit={read} className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Lien du PDF (https://…)"
            className={`${inputCls} min-w-[260px] flex-1 text-xs`}
            aria-label="Lien du calendrier PDF"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
          >
            {busy && rows == null ? "Lecture…" : "Lire le calendrier"}
          </button>
        </form>

        {error && <p className="mt-2 text-xs text-cardinal">{error}</p>}
        {info && <p className="mt-2 text-xs font-semibold text-emerald-700">{info}</p>}

        {rows && (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <b className="text-navy">{selectedCount} sélectionnée{selectedCount > 1 ? "s" : ""}</b>
              <span className="text-ink/40">sur {rows.length} lues</span>
              <button type="button" onClick={() => setAll(true)} className="rounded-full border border-ink/15 bg-white px-2.5 py-1 font-semibold text-ink/70 hover:bg-sand">
                Tout cocher
              </button>
              <button type="button" onClick={() => setAll(false)} className="rounded-full border border-ink/15 bg-white px-2.5 py-1 font-semibold text-ink/70 hover:bg-sand">
                Tout décocher
              </button>
              <select value={org} onChange={(e) => setOrg(e.target.value)} className={`${inputCls} text-xs`} aria-label="Organisateur">
                <option value="">Tous les organisateurs</option>
                {orgs.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-ink/60">
                <input type="checkbox" checked={hideDup} onChange={(e) => setHideDup(e.target.checked)} />
                Masquer celles déjà au calendrier
              </label>
              <button
                type="button"
                onClick={doImport}
                disabled={busy || selectedCount === 0}
                className="ml-auto rounded-full bg-cardinal px-3 py-1.5 font-semibold text-white hover:bg-cardinal-dark disabled:opacity-50"
              >
                {busy ? "Import…" : `Importer la sélection (${selectedCount})`}
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg bg-white">
              <table className="w-full min-w-[1080px] border-collapse text-xs">
                <thead>
                  <tr className="text-left text-[10px] font-semibold uppercase tracking-wide text-ink/40">
                    <th className="px-2 pb-2 pt-3">Importer</th>
                    <th className="px-2 pb-2 pt-3">Date de début</th>
                    <th className="px-2 pb-2 pt-3">Heure</th>
                    <th className="px-2 pb-2 pt-3">Nb jours</th>
                    <th className="px-2 pb-2 pt-3">Intitulé</th>
                    <th className="px-2 pb-2 pt-3">Lien FFN</th>
                    <th className="px-2 pb-2 pt-3">Lieu</th>
                    <th className="px-2 pb-2 pt-3">Commentaire</th>
                    <th className="px-2 pb-2 pt-3">Bassin</th>
                    <th className="px-2 pb-2 pt-3">Catégories</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 && (
                    <tr><td colSpan={10} className="px-2 py-4 text-center text-ink/40">Aucune compétition à afficher avec ces filtres.</td></tr>
                  )}
                  {visible.map((r) => (
                    <tr key={r.key} className={`border-b border-ink/5 align-top last:border-0 ${r.selected ? "" : "opacity-60"}`}>
                      <td className="px-2 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          disabled={!r.start_date}
                          onChange={(e) => patch(r.key, { selected: e.target.checked })}
                          aria-label={`Importer ${r.title}`}
                          className="h-4 w-4"
                        />
                        {r.duplicate && <p className="mt-1 text-[10px] font-semibold text-emerald-700">déjà là</p>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <input
                          type="date"
                          value={r.start_date}
                          onChange={(e) => patch(r.key, { start_date: e.target.value, selected: r.selected || (!!e.target.value && !r.duplicate) })}
                          className={`${inputCls} w-36`}
                        />
                        {r.warnings?.length > 0 && <p className="mt-1 max-w-[9rem] text-[10px] text-amber-700">{r.warnings.join(", ")}{r.date_raw ? ` (« ${r.date_raw} »)` : ""}</p>}
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="time" value={r.start_time} onChange={(e) => patch(r.key, { start_time: e.target.value })} className={`${inputCls} w-24`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="number" min="1" max="31" value={r.nb_days} onChange={(e) => patch(r.key, { nb_days: e.target.value })} className={`${inputCls} w-14`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.title} onChange={(e) => patch(r.key, { title: e.target.value })} className={`${inputCls} w-56`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.ffn_link ?? ""} onChange={(e) => patch(r.key, { ffn_link: e.target.value })} placeholder="Lien" className={`${inputCls} w-44`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.location} onChange={(e) => patch(r.key, { location: e.target.value })} className={`${inputCls} w-32`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.comment} onChange={(e) => patch(r.key, { comment: e.target.value })} className={`${inputCls} w-52`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <select value={r.pool_length ?? ""} onChange={(e) => patch(r.key, { pool_length: e.target.value ? Number(e.target.value) : null })} className={`${inputCls} w-20`}>
                          <option value="">Bassin</option>
                          <option value="25">25m</option>
                          <option value="50">50m</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.categories} onChange={(e) => patch(r.key, { categories: e.target.value })} className={`${inputCls} w-32`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {excluded.length > 0 && (
              <p className="text-[11px] text-ink/40">
                Lignes ignorées (pas des compétitions) : {excluded.join(" · ")}.
              </p>
            )}
          </div>
        )}
      </details>
    </div>
  );
}

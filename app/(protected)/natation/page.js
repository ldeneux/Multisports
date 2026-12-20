import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, msToSwimTime, computeCurrentSeasonYear, ffnLiveUrl, ffnCompetitionResultsUrl, ffnCompetitionIdFromLink } from "@/lib/utils";
import SyncButton from "@/components/SyncButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import ConfirmDialogButton from "@/components/ConfirmDialogButton";
import PlannedYearSelect from "@/components/PlannedYearSelect";
import PlannedPdfImport from "@/components/PlannedPdfImport";
import UrlSelect from "@/components/UrlSelect";
import MedalIcon from "@/components/MedalIcon";
import MedalPicker from "@/components/MedalPicker";
import { SwimRadarChart, SwimPercentileTrendChart, SwimScatterChart, SwimTimeTrendChart } from "@/components/SwimCharts";
import {
  syncClubCompetitions,
  toggleSwimmerFlag,
  addPlannedCompetition,
  updatePlannedCompetition,
  deletePlannedCompetition,
} from "./actions";

export const dynamic = "force-dynamic";
// La synchro FFN (appelée via l'action syncClubCompetitions depuis cette
// page) peut enchaîner plusieurs appels réseau : on demande explicitement
// plus de temps qu'une requête classique (le max réel dépend du plan
// Vercel, ceci est une demande, pas une garantie).
export const maxDuration = 60;

function SyncCard({ ps }) {
  return (
    <div className="rounded-card bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-lg uppercase tracking-tight text-navy">
            Synchro club — {ps.participants?.first_name ?? "Natation"}
          </p>
          <p className="text-sm text-ink/50">
            Récupère toutes les compétitions départementales du club (et tous les
            nageurs qui y ont participé) pour une saison donnée.
          </p>
        </div>
      </div>

      <form action={syncClubCompetitions} className="mt-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="participant_sport_id" value={ps.id} />
        <label className="text-xs font-semibold text-ink/50">
          ID club FFN
          <input
            name="ffn_club_id"
            defaultValue={ps.ffn_club_id ?? ""}
            placeholder="ex. 836"
            className="mt-1 w-28 rounded-lg border border-ink/15 px-2 py-1 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-ink/50">
          Saison (année de fin)
          <input
            name="season_year"
            defaultValue={computeCurrentSeasonYear()}
            className="mt-1 w-24 rounded-lg border border-ink/15 px-2 py-1 text-sm"
          />
        </label>
        <SyncButton
          pendingLabel="Synchronisation..."
          className="rounded-full bg-lagoon px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          Synchroniser
        </SyncButton>
      </form>

      {ps.last_ffn_sync_at && (
        <p className={`mt-2 text-xs ${ps.last_ffn_sync_error ? "text-cardinal-dark" : "text-ink/40"}`}>
          Dernière synchro : {formatDateTime(ps.last_ffn_sync_at)} —{" "}
          {ps.last_ffn_sync_error ?? ps.last_ffn_sync_summary ?? "OK"}
        </p>
      )}
    </div>
  );
}

// Calendrier prévisionnel saisi à la main : la synchro FFN ne récupère les
// compétitions qu'UNE FOIS leurs résultats publiés, donc les compétitions à
// venir de la saison n'apparaissent nulle part ailleurs tant qu'elles n'ont
// pas eu lieu. Ce tableau comble ce manque — aucune donnée n'y est
// synchronisée automatiquement, tout est saisi à la main, et reste
// entièrement éditable/supprimable (contrairement aux lignes issues de la
// FFN ailleurs dans l'app).
// Une vraie <table> HTML (plutôt qu'une grille CSS dupliquée entre l'en-tête
// et les lignes) garantit que les colonnes s'alignent toujours correctement
// — plus de décalage ni de débordement. Chaque ligne "Enregistrer" est son
// propre <form>, associé à ses <input> via l'attribut form="..." (les
// <input> vivent dans des <td>, donc en dehors de la balise <form> elle-même
// — c'est la façon standard de faire un formulaire par ligne de tableau).
// Les deux liens d'une compétition FFN, séparés par « / » : le live (liveffn.com) et les résultats (extranat).
// Sans identifiant de compétition reconnaissable, on garde le lien tel qu'il a été saisi.
function FfnLinks({ id, fallbackUrl }) {
  const linkClass = "font-semibold text-lagoon hover:underline";
  if (id) {
    return (
      <span className="whitespace-nowrap">
        <a href={ffnLiveUrl(id)} target="_blank" rel="noopener noreferrer" className={linkClass}>LiveFFN</a>
        <span className="text-ink/40"> / </span>
        <a href={ffnCompetitionResultsUrl(id)} target="_blank" rel="noopener noreferrer" className={linkClass}>FFN</a>
      </span>
    );
  }
  if (/^https?:\/\//i.test(fallbackUrl || "")) {
    return (
      <a href={fallbackUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>Ouvrir</a>
    );
  }
  return null;
}

function PlannedCompetitionRow({ row }) {
  const formId = `planned-${row.id}`;
  return (
    <tr className="border-b border-ink/5 last:border-0">
      <td className="whitespace-nowrap px-2 py-1.5">
        <form id={formId} action={updatePlannedCompetition}>
          <input type="hidden" name="planned_competition_id" value={row.id} />
        </form>
        <input
          type="date"
          form={formId}
          name="start_date"
          defaultValue={row.start_date}
          required
          className="w-36 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <input
          type="time"
          form={formId}
          name="start_time"
          defaultValue={row.start_time ?? ""}
          className="w-24 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <input
          type="number"
          min="1"
          form={formId}
          name="nb_days"
          defaultValue={row.nb_days}
          className="w-14 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <input
          form={formId}
          name="title"
          defaultValue={row.title ?? ""}
          placeholder="Intitulé de la compétition"
          className="w-56 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <input
          form={formId}
          name="ffn_link"
          defaultValue={row.ffn_link ?? ""}
          placeholder="Lien FFN"
          className="w-44 rounded-lg border border-ink/15 px-2 py-1"
        />
        <div className="mt-0.5 text-[11px]">
          <FfnLinks id={ffnCompetitionIdFromLink(row.ffn_link)} fallbackUrl={row.ffn_link} />
        </div>
      </td>
      <td className="px-2 py-1.5">
        <input
          form={formId}
          name="location"
          defaultValue={row.location ?? ""}
          placeholder="Lieu"
          className="w-32 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <input
          form={formId}
          name="comment"
          defaultValue={row.comment ?? ""}
          placeholder="Commentaire"
          className="w-40 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="px-2 py-1.5">
        <select
          form={formId}
          name="pool_length"
          defaultValue={row.pool_length ?? ""}
          className="w-20 rounded-lg border border-ink/15 px-2 py-1"
        >
          <option value="">Bassin</option>
          <option value="25">25m</option>
          <option value="50">50m</option>
        </select>
      </td>
      <td className="px-2 py-1.5">
        <input
          form={formId}
          name="categories"
          defaultValue={row.categories ?? ""}
          placeholder="Catégories"
          className="w-32 rounded-lg border border-ink/15 px-2 py-1"
        />
      </td>
      <td className="whitespace-nowrap px-2 py-1.5">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            form={formId}
            className="rounded-full bg-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-light"
          >
            Enregistrer
          </button>
          <form action={deletePlannedCompetition}>
            <input type="hidden" name="planned_competition_id" value={row.id} />
            <ConfirmDialogButton
              title="Supprimer cette compétition du calendrier ?"
              name={row.title || row.location || "Compétition sans intitulé"}
              details={[
                row.start_date ? formatDate(row.start_date) : null,
                row.title && row.location ? row.location : null,
              ]}
              className="text-xs font-semibold text-ink/30 hover:text-cardinal"
            >
              ✕
            </ConfirmDialogButton>
          </form>
        </div>
      </td>
    </tr>
  );
}

function NewPlannedCompetitionRow({ ps }) {
  const formId = `planned-new-${ps.id}`;
  return (
    <tr className="bg-sand">
      <td className="whitespace-nowrap px-2 py-1.5">
        <form id={formId} action={addPlannedCompetition}>
          <input type="hidden" name="participant_sport_id" value={ps.id} />
        </form>
        <input type="date" form={formId} name="start_date" required className="w-36 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input type="time" form={formId} name="start_time" className="w-24 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input type="number" min="1" form={formId} name="nb_days" defaultValue="1" className="w-14 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input form={formId} name="title" placeholder="Intitulé de la compétition" className="w-56 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input form={formId} name="ffn_link" placeholder="Lien FFN" className="w-44 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input form={formId} name="location" placeholder="Lieu" className="w-32 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <input form={formId} name="comment" placeholder="Commentaire" className="w-40 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="px-2 py-1.5">
        <select form={formId} name="pool_length" defaultValue="" className="w-20 rounded-lg border border-ink/15 px-2 py-1">
          <option value="">Bassin</option>
          <option value="25">25m</option>
          <option value="50">50m</option>
        </select>
      </td>
      <td className="px-2 py-1.5">
        <input form={formId} name="categories" placeholder="Catégories" className="w-32 rounded-lg border border-ink/15 px-2 py-1" />
      </td>
      <td className="whitespace-nowrap px-2 py-1.5">
        <button
          type="submit"
          form={formId}
          className="rounded-full bg-cardinal px-3 py-1.5 text-xs font-semibold text-white hover:bg-cardinal-dark"
        >
          Ajouter
        </button>
      </td>
    </tr>
  );
}

// Compétition passée issue de la FFN (swim_results / relais) : lecture seule,
// mêmes colonnes que le calendrier saisi à la main pour que tout s'aligne.
function PastCompetitionRow({ comp }) {
  return (
    <tr className="border-b border-ink/5 bg-sand/40 text-ink/70 last:border-0">
      <td className="whitespace-nowrap px-2 py-1.5">{formatDate(comp.competition_date)}</td>
      <td className="px-2 py-1.5 text-ink/30">—</td>
      <td className="px-2 py-1.5 text-ink/30">—</td>
      <td className="px-2 py-1.5">
        <span className="font-semibold text-ink/80">{comp.name}</span>{" "}
        <span className="rounded-full bg-lagoon-light px-1.5 py-0.5 text-[10px] font-semibold text-lagoon">FFN</span>
      </td>
      <td className="px-2 py-1.5">
        <FfnLinks id={comp.ffn_competition_id} />
      </td>
      <td className="px-2 py-1.5">{comp.city ?? ""}</td>
      <td className="px-2 py-1.5"></td>
      <td className="whitespace-nowrap px-2 py-1.5">{comp.pool_length ? `${comp.pool_length}m` : ""}</td>
      <td className="px-2 py-1.5">{comp.level ?? ""}</td>
      <td className="px-2 py-1.5"></td>
    </tr>
  );
}

function PlannedCompetitionsCard({ ps, plannedCompetitions, pastCompetitions, planYear, yearBasePath }) {
  // Lignes saisies à la main + compétitions passées de la nageuse, triées par date.
  const entries = [
    ...plannedCompetitions.map((row) => ({ kind: "planned", date: row.start_date ?? "", row })),
    ...pastCompetitions.map((comp) => ({ kind: "past", date: comp.competition_date ?? "", comp })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const years = [...new Set(entries.map((e) => e.date.slice(0, 4)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  const selectedYear = years.includes(planYear) ? planYear : "all";
  const visible = selectedYear === "all" ? entries : entries.filter((e) => e.date.startsWith(selectedYear));

  return (
    // Ouvert quand un filtre d'année est demandé (la sélection recharge la page).
    <details open={planYear != null} className="rounded-card bg-white shadow-sm">
      <summary className="cursor-pointer p-4 text-sm font-semibold text-navy">
        Calendrier prévisionnel — {ps.participants?.first_name ?? "Natation"} ({visible.length})
      </summary>

      <div className="flex items-center gap-2 border-t border-ink/5 px-4 py-3">
        <span className="text-xs font-semibold text-ink/50">Année</span>
        <PlannedYearSelect years={years} value={selectedYear} basePath={yearBasePath} />
      </div>

      <PlannedPdfImport participantSportId={ps.id} />

      <div className="overflow-x-auto border-t border-ink/5">
        <table className="w-full min-w-[1020px] border-collapse text-xs">
          <thead>
            <tr className="text-left text-[10px] font-semibold uppercase tracking-wide text-ink/40">
              <th className="px-2 pb-2 pt-3">Date de début</th>
              <th className="px-2 pb-2 pt-3">Heure</th>
              <th className="px-2 pb-2 pt-3">Nb jours</th>
              <th className="px-2 pb-2 pt-3">Intitulé</th>
              <th className="px-2 pb-2 pt-3">Lien FFN</th>
              <th className="px-2 pb-2 pt-3">Lieu</th>
              <th className="px-2 pb-2 pt-3">Commentaire</th>
              <th className="px-2 pb-2 pt-3">Bassin</th>
              <th className="px-2 pb-2 pt-3">Catégories</th>
              <th className="px-2 pb-2 pt-3"></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) =>
              e.kind === "planned" ? (
                <PlannedCompetitionRow key={`p-${e.row.id}`} row={e.row} />
              ) : (
                <PastCompetitionRow key={`f-${e.comp.id}`} comp={e.comp} />
              )
            )}
            <NewPlannedCompetitionRow ps={ps} />
          </tbody>
        </table>
      </div>
    </details>
  );
}

function MeetDetails({ rows, highlightSwimmerId }) {
  const sorted = [...rows].sort((a, b) => {
    if (a.time_ms == null) return 1;
    if (b.time_ms == null) return -1;
    return a.time_ms - b.time_ms;
  });

  return (
    <div className="space-y-0.5 bg-navy/5 px-4 py-2">
      {sorted.map((r, i) => {
        const isFollowed = r.swimmer_id === highlightSwimmerId;
        const line = (
          <div
            className={`flex items-center justify-between rounded px-2 py-1 text-xs ${
              isFollowed
                ? "bg-cardinal-light font-semibold text-cardinal-dark"
                : r.swimmers?.is_flagged
                ? "bg-lagoon-light text-navy"
                : "text-ink/60"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {i + 1}. {r.swimmers?.full_name}
              {r.swimmers?.club ? ` · ${r.swimmers.club}` : ""}
              {isFollowed && r.medal && <MedalIcon kind={r.medal} size={15} />}
            </span>
            <span className="font-display">{r.time_ms != null ? msToSwimTime(r.time_ms) : r.time_label}</span>
          </div>
        );
        // Clic sur la nageuse suivie : menu pour lui attribuer une médaille pour cette course.
        return isFollowed ? (
          <MedalPicker key={r.id} kind="result" id={r.id} medal={r.medal ?? null}>
            {line}
          </MedalPicker>
        ) : (
          <div key={r.id}>{line}</div>
        );
      })}
    </div>
  );
}

const GENDER_LABELS = { F: "Dames", M: "Messieurs", X: "Mixtes" };

// Classement complet des ÉQUIPES d'une course de relais (garçons + filles
// mélangés si le relais est mixte), triées par temps cumulé, avec pour
// chaque relayeur son propre temps ET le temps cumulé de l'équipe à ce
// stade.
function RelayFieldDetails({ teams, highlightSwimmerId }) {
  return (
    <div className="space-y-2 bg-navy/5 px-4 py-2">
      {teams.map((team, i) => (
        <div key={team.id} className="rounded-lg bg-white p-2 text-xs shadow-sm">
          <div className="flex items-center justify-between font-semibold text-ink">
            <span>
              {i + 1}. {team.club ?? "Club inconnu"}
            </span>
            <span className="font-display text-sm text-navy">
              {team.team_time_ms != null ? msToSwimTime(team.team_time_ms) : "—"}
              {team.points ? ` · ${team.points}p` : ""}
            </span>
          </div>
          <div className="mt-1 space-y-0.5">
            {(team.swim_relay_legs ?? [])
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((leg) => {
                const isFollowed = !!(leg.swimmers && highlightSwimmerId && leg.swimmer_id === highlightSwimmerId);
                const line = (
                  <div className={`flex items-center justify-between px-1 ${isFollowed ? "font-semibold text-cardinal-dark" : "text-ink/60"}`}>
                    <span className="flex items-center gap-1.5">
                      {leg.position}. {leg.swimmers?.full_name ?? "?"}
                      {isFollowed && team.medal && <MedalIcon kind={team.medal} size={15} />}
                    </span>
                    <span className="flex gap-3 font-display">
                      <span>{leg.leg_time_ms != null ? msToSwimTime(leg.leg_time_ms) : "—"}</span>
                      <span className="text-ink/40">
                        ({leg.cumulative_time_ms != null ? msToSwimTime(leg.cumulative_time_ms) : "—"})
                      </span>
                    </span>
                  </div>
                );
                // Clic sur la relayeuse suivie : médaille pour ce relais (attribuée à l'équipe).
                return isFollowed ? (
                  <MedalPicker key={leg.position} kind="relay" id={team.id} medal={team.medal ?? null}>
                    {line}
                  </MedalPicker>
                ) : (
                  <div key={leg.position}>{line}</div>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

// Une ligne compacte pour une performance (utilisée par les deux vues).
function ResultRow({ r, showEventName, meetRowsByKey, relayFieldByKey, swimmerId, striped }) {
  const key = `${r.competition_id}-${r.event_name}-${r.gender}-${r.relay_ffn_result_id ?? "solo"}`;
  const relayField = relayFieldByKey[key];
  const meetRows = relayField ? null : meetRowsByKey[key];
  const expandable = !!relayField || !!meetRows;
  const count = relayField ? relayField.teams.length : meetRows?.length ?? 0;

  const cityLabel = relayField
    ? `${r.swim_competitions?.city ?? r.swim_competitions?.name ?? ""} (${relayField.eventName}${
        r.gender ? ` ${GENDER_LABELS[r.gender] ?? ""}` : ""
      })`
    : r.swim_competitions?.city ?? r.swim_competitions?.name ?? "";
  // Médaille de la course : sur le résultat, ou sur l'équipe quand c'est un relais.
  const medal = relayField
    ? relayField.teams.find((t) => t.ffn_result_id === r.relay_ffn_result_id)?.medal ?? null
    : r.medal ?? null;

  const rowContent = (
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
      {showEventName && <span className="w-28 shrink-0 font-semibold text-ink">{r.event_name}</span>}
      <span className="w-24 shrink-0 text-right font-display text-lg text-navy">
        {r.time_ms != null ? msToSwimTime(r.time_ms) : r.time_label ?? "—"}
      </span>
      <span className="hidden min-w-0 flex-1 items-center gap-1.5 text-xs text-ink/50 sm:flex">
        <span className="truncate">{cityLabel}</span>
        {medal && <MedalIcon kind={medal} size={16} />}
      </span>
      {medal && (
        <span className="sm:hidden">
          <MedalIcon kind={medal} size={16} />
        </span>
      )}
      <span className="shrink-0 text-xs text-ink/50">
        {r.swim_competitions?.competition_date
          ? formatDate(r.swim_competitions.competition_date, { weekday: false })
          : ""}
      </span>
      <span className="w-12 shrink-0 text-right text-xs italic text-lagoon">
        {r.points ? `${r.points}p` : ""}
      </span>
      {r.competition_id && (
        <Link
          href={`/natation?tab=suivi&competition=${r.competition_id}&nage=${encodeURIComponent(
            `${r.event_name}|${r.gender}|${r.swim_competitions?.pool_length ?? r.pool_length}`
          )}`}
          title="Voir le suivi pour cette compétition"
          className="shrink-0 text-ink/25 hover:text-lagoon"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 20V10M12 20V4M20 20v-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      )}
      {expandable ? (
        <span className="shrink-0 text-xs font-semibold text-cardinal">⭐ {count}</span>
      ) : (
        <span className="w-8 shrink-0" />
      )}
    </summary>
  );

  const bg = striped ? "bg-lagoon-light/40" : "bg-white";

  if (!expandable) {
    return <div className={bg}>{rowContent}</div>;
  }

  return (
    <details className={bg}>
      {rowContent}
      {relayField ? (
        <RelayFieldDetails teams={relayField.teams} highlightSwimmerId={swimmerId} />
      ) : (
        <MeetDetails rows={meetRows} highlightSwimmerId={swimmerId} />
      )}
    </details>
  );
}

// "1ère relayeuse" / "3e relayeur" — position + genre de l'équipe.
function relayLegLabel(position, gender) {
  const fem = gender === "F";
  if (position === 1) return fem ? "1ère relayeuse" : "1er relayeur";
  return `${position}e ${fem ? "relayeuse" : "relayeur"}`;
}

// "4x50 Nage Libre" + position 1 -> "50m Nage Libre". Pour un 4 Nages,
// l'ordre officiel est Dos, Brasse, Papillon, Nage Libre (le 1er relayeur
// nage donc le Dos) — même logique que côté sync (actions.js).
function relayLegDistanceStroke(eventName, position) {
  const match = (eventName ?? "").match(/^(\d+)\s*x\s*(\d+)\s*(.+)$/i);
  if (!match) return "";
  const legDistance = match[2];
  const baseStroke = match[3].trim();
  const isMedley = /4 Nages/i.test(baseStroke);
  const stroke = isMedley ? ["Dos", "Brasse", "Papillon", "Nage Libre"][position - 1] ?? baseStroke : baseStroke;
  return `${legDistance}m ${stroke}`;
}

// Pour trier les groupes d'épreuves de relais dans le même ordre que les
// épreuves individuelles (par distance totale croissante).
function relayEventTotalDistance(eventName) {
  const match = (eventName ?? "").match(/^(\d+)\s*x\s*(\d+)/i);
  if (!match) return 0;
  return parseInt(match[1], 10) * parseInt(match[2], 10);
}

// Une ligne = un relais nagé par la nageuse suivie, pour une équipe précise.
// Contrairement à ResultRow (performance individuelle), le temps affiché en
// gros est celui de l'ÉQUIPE, pas son propre temps de relais — sa propre
// performance (poste + temps + équivalent individuel) passe dans le libellé.
function RelayResultRow({ leg, showEventName, relayFieldByTeamId, swimmerId, striped }) {
  const team = leg.swim_relay_teams;
  if (!team) return null;

  const relayField = relayFieldByTeamId[team.id];
  const expandable = !!relayField;
  const count = relayField ? relayField.teams.length : 0;

  const cityLabel = team.swim_competitions?.city ?? team.swim_competitions?.name ?? "";
  const legDetail = relayLegDistanceStroke(team.event_name, leg.position);
  const label = `${cityLabel} (${relayLegLabel(leg.position, team.gender)} - ${
    leg.leg_time_ms != null ? msToSwimTime(leg.leg_time_ms) : "—"
  }${legDetail ? ` (${legDetail})` : ""})`;

  const eventLabel = `${team.event_name}${team.gender ? ` ${GENDER_LABELS[team.gender] ?? ""}` : ""}`;

  const rowContent = (
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
      {showEventName && <span className="w-28 shrink-0 font-semibold text-ink">{eventLabel}</span>}
      <span className="w-24 shrink-0 text-right font-display text-lg text-navy">
        {team.team_time_ms != null ? msToSwimTime(team.team_time_ms) : "—"}
      </span>
      <span className="hidden min-w-0 flex-1 items-center gap-1.5 text-xs text-ink/50 sm:flex">
        <span className="truncate">{label}</span>
        {team.medal && <MedalIcon kind={team.medal} size={16} />}
      </span>
      {team.medal && (
        <span className="sm:hidden">
          <MedalIcon kind={team.medal} size={16} />
        </span>
      )}
      <span className="shrink-0 text-xs text-ink/50">
        {team.swim_competitions?.competition_date
          ? formatDate(team.swim_competitions.competition_date, { weekday: false })
          : ""}
      </span>
      <span className="w-12 shrink-0 text-right text-xs italic text-lagoon">
        {team.points ? `${team.points}p` : ""}
      </span>
      {expandable ? (
        <span className="shrink-0 text-xs font-semibold text-cardinal">⭐ {count}</span>
      ) : (
        <span className="w-8 shrink-0" />
      )}
    </summary>
  );

  const bg = striped ? "bg-lagoon-light/40" : "bg-white";

  if (!expandable) {
    return <div className={bg}>{rowContent}</div>;
  }

  return (
    <details className={bg}>
      {rowContent}
      <RelayFieldDetails teams={relayField.teams} highlightSwimmerId={swimmerId} />
    </details>
  );
}

// Vue Relais (historique complet) : groupée par bassin PUIS par épreuve de
// relais, chaque groupe trié chronologiquement — même principe que
// PerformancesByEvent, mais construite depuis swim_relay_legs (qui seule
// contient TOUS les relais nagés par la nageuse, quelle que soit sa
// position, contrairement à swim_results qui ne garde que le 1er relayeur).
function RelayByEvent({ relayLegs, relayFieldByTeamId, swimmerId }) {
  const byPool = {};
  relayLegs.forEach((leg) => {
    const pool = leg.swim_relay_teams?.swim_competitions?.pool_length ?? "?";
    const eventKey = `${leg.swim_relay_teams?.event_name}|${leg.swim_relay_teams?.gender}`;
    if (!byPool[pool]) byPool[pool] = {};
    if (!byPool[pool][eventKey]) byPool[pool][eventKey] = [];
    byPool[pool][eventKey].push(leg);
  });

  return (
    <div className="space-y-4">
      {Object.entries(byPool).map(([pool, events]) => (
        <div key={pool} className="overflow-hidden rounded-card shadow-sm">
          <div className="bg-navy px-4 py-2 text-white">
            <p className="font-display text-sm uppercase tracking-tight">Relais</p>
            <p className="text-xs opacity-70">Bassin : {pool} mètres</p>
          </div>
          <div>
            {Object.entries(events)
              .sort((a, b) => {
                const da = relayEventTotalDistance(a[1][0]?.swim_relay_teams?.event_name);
                const db = relayEventTotalDistance(b[1][0]?.swim_relay_teams?.event_name);
                return da - db || a[0].localeCompare(b[0]);
              })
              .map(([eventKey, legs]) => {
                const team0 = legs[0]?.swim_relay_teams;
                const eventLabel = `${team0?.event_name ?? ""}${
                  team0?.gender ? ` ${GENDER_LABELS[team0.gender] ?? ""}` : ""
                }`;
                const sortedLegs = [...legs].sort((a, b) =>
                  (a.swim_relay_teams?.swim_competitions?.competition_date ?? "").localeCompare(
                    b.swim_relay_teams?.swim_competitions?.competition_date ?? ""
                  )
                );
                return (
                  <div key={eventKey}>
                    <p className="bg-sand px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink/60">
                      {eventLabel}
                    </p>
                    {sortedLegs.map((leg, i) => (
                      <RelayResultRow
                        key={leg.id}
                        leg={leg}
                        showEventName={false}
                        relayFieldByTeamId={relayFieldByTeamId}
                        swimmerId={swimmerId}
                        striped={i % 2 === 0}
                      />
                    ))}
                  </div>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

function RelayTab({ swimmerId, relayLegs, relayFieldByTeamId }) {
  if (!swimmerId) {
    return (
      <p className="rounded-card bg-white p-8 text-center text-ink/60 shadow-sm">
        Pas encore de nageuse à afficher — lance une synchro, ou va dans l'onglet
        Participants pour en suivre une.
      </p>
    );
  }

  if (relayLegs.length === 0) {
    return (
      <p className="rounded-card bg-white p-6 text-sm text-ink/50 shadow-sm">
        Aucun relais enregistré pour l'instant.
      </p>
    );
  }

  return <RelayByEvent relayLegs={relayLegs} relayFieldByTeamId={relayFieldByTeamId} swimmerId={swimmerId} />;
}


function MppTable({ rows, meetRowsByKey, relayFieldByKey, swimmerId }) {
  const byPool = {};
  rows.forEach((r) => {
    const pool = r.swim_competitions?.pool_length ?? r.pool_length ?? "?";
    if (!byPool[pool]) byPool[pool] = [];
    byPool[pool].push(r);
  });

  return (
    <div className="space-y-4">
      {Object.entries(byPool).map(([pool, poolRows]) => (
        <div key={pool} className="overflow-hidden rounded-card shadow-sm">
          <div className="bg-navy px-4 py-2 text-white">
            <p className="font-display text-sm uppercase tracking-tight">
              Meilleures Performances Personnelles (MPP)
            </p>
            <p className="text-xs opacity-70">Bassin : {pool} mètres</p>
          </div>
          <div>
            {poolRows.map((r, i) => (
              <ResultRow
                key={r.id}
                r={r}
                showEventName
                meetRowsByKey={meetRowsByKey}
                relayFieldByKey={relayFieldByKey}
                swimmerId={swimmerId}
                striped={i % 2 === 0}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Vue Performances (historique complet) : groupée par bassin PUIS par
// épreuve, chaque groupe d'épreuve trié chronologiquement — pour suivre la
// progression au fil des compétitions plutôt qu'une liste en vrac.
function PerformancesByEvent({ results, meetRowsByKey, relayFieldByKey, swimmerId }) {
  const byPool = {};
  results.forEach((r) => {
    const pool = r.swim_competitions?.pool_length ?? r.pool_length ?? "?";
    if (!byPool[pool]) byPool[pool] = {};
    if (!byPool[pool][r.event_name]) byPool[pool][r.event_name] = [];
    byPool[pool][r.event_name].push(r);
  });

  return (
    <div className="space-y-4">
      {Object.entries(byPool).map(([pool, events]) => (
        <div key={pool} className="overflow-hidden rounded-card shadow-sm">
          <div className="bg-navy px-4 py-2 text-white">
            <p className="font-display text-sm uppercase tracking-tight">Performances</p>
            <p className="text-xs opacity-70">Bassin : {pool} mètres</p>
          </div>
          <div>
            {Object.entries(events)
              .sort((a, b) => {
                const da = a[1][0]?.distance_m ?? 0;
                const db = b[1][0]?.distance_m ?? 0;
                return da - db || a[0].localeCompare(b[0]);
              })
              .map(([eventName, rows]) => {
                const sortedRows = [...rows].sort((a, b) =>
                  (a.swim_competitions?.competition_date ?? "").localeCompare(
                    b.swim_competitions?.competition_date ?? ""
                  )
                );
                return (
                  <div key={eventName}>
                    <p className="bg-sand px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink/60">
                      {eventName}
                    </p>
                    {sortedRows.map((r, i) => (
                      <ResultRow
                        key={r.id}
                        r={r}
                        showEventName={false}
                        meetRowsByKey={meetRowsByKey}
                        relayFieldByKey={relayFieldByKey}
                        swimmerId={swimmerId}
                        striped={i % 2 === 0}
                      />
                    ))}
                  </div>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PerformancesTab({ swimmerId, results, mppRows, view, meetRowsByKey, relayFieldByKey }) {
  if (!swimmerId) {
    return (
      <p className="rounded-card bg-white p-8 text-center text-ink/60 shadow-sm">
        Pas encore de nageuse à afficher — lance une synchro, ou va dans l'onglet
        Participants pour en suivre une.
      </p>
    );
  }

  if (results.length === 0) {
    return (
      <p className="rounded-card bg-white p-6 text-sm text-ink/50 shadow-sm">
        Aucune performance enregistrée pour l'instant — lance une synchro ci-dessus.
      </p>
    );
  }

  if (view === "mpp") {
    return (
      <MppTable
        rows={mppRows}
        meetRowsByKey={meetRowsByKey}
        relayFieldByKey={relayFieldByKey}
        swimmerId={swimmerId}
      />
    );
  }

  return (
    <PerformancesByEvent
      results={results}
      meetRowsByKey={meetRowsByKey}
      relayFieldByKey={relayFieldByKey}
      swimmerId={swimmerId}
    />
  );
}

function ParticipantsTab({ searchResults, followed, hasQuery, query }) {
  return (
    <div className="space-y-6">
      <form className="flex flex-wrap gap-2 rounded-card bg-white p-3 shadow-sm">
        <input type="hidden" name="tab" value="participants" />
        <input
          name="q"
          defaultValue={query}
          placeholder="Chercher une nageuse par nom ou club..."
          className="min-w-[240px] flex-1 rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          className="rounded-full bg-navy px-4 py-1.5 text-sm font-semibold text-white hover:bg-navy-light"
        >
          Rechercher
        </button>
      </form>

      {hasQuery && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/40">
            Résultats de recherche
          </h3>
          {searchResults.length === 0 ? (
            <p className="rounded-card bg-white p-4 text-sm text-ink/50 shadow-sm">
              Aucune nageuse trouvée pour "{query}".
            </p>
          ) : (
            <div className="space-y-1.5">
              {searchResults.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-card bg-white p-3 shadow-sm"
                >
                  <div>
                    <p className="font-semibold text-ink">{s.full_name}</p>
                    <p className="text-sm text-ink/50">
                      {s.club ?? "Club inconnu"}
                      {s.birth_year ? ` · ${s.birth_year}` : ""}
                    </p>
                  </div>
                  {s.is_flagged ? (
                    <span className="rounded-full bg-cardinal-light px-3 py-1 text-xs font-semibold text-cardinal-dark">
                      ⭐ Déjà suivie
                    </span>
                  ) : (
                    <form action={toggleSwimmerFlag}>
                      <input type="hidden" name="swimmer_id" value={s.id} />
                      <input type="hidden" name="currently_flagged" value="false" />
                      <button
                        type="submit"
                        className="rounded-full bg-lagoon px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
                      >
                        + Suivre
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/40">
          Nageuses suivies ({followed.length})
        </h3>
        {followed.length === 0 ? (
          <p className="rounded-card bg-white p-4 text-sm text-ink/50 shadow-sm">
            Personne à suivre pour l'instant — cherche une nageuse ci-dessus pour l'ajouter.
          </p>
        ) : (
          <div className="space-y-1.5">
            {followed.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-card bg-white p-3 shadow-sm"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {s.full_name}
                    {s.participant_id && (
                      <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-xs font-semibold text-white">
                        Une de mes filles
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-ink/50">
                    {s.club ?? "Club inconnu"}
                    {s.birth_year ? ` · ${s.birth_year}` : ""}
                  </p>
                </div>
                <form action={toggleSwimmerFlag}>
                  <input type="hidden" name="swimmer_id" value={s.id} />
                  <input type="hidden" name="currently_flagged" value="true" />
                  <button
                    type="submit"
                    className="rounded-full bg-sand px-3 py-1 text-xs font-semibold text-ink/50 hover:text-cardinal"
                  >
                    Retirer
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// Score de 0 à 100 de `timeMs` au sein du champ [best, worst] (best = temps
// le plus rapide connu sur l'épreuve, worst = le plus lent). Volontairement
// une interpolation linéaire sur le TEMPS réel (pas sur le rang / la
// position dans la liste) : deux nageuses séparées de 3 secondes dans un
// groupe où tout le monde se tient en 0.2s doivent avoir un écart de score
// nettement plus grand que deux nageuses qui se suivent à 0.1s d'intervalle
// — un simple classement (1er, 2e, 3e...) gommerait cet écart.
function percentileFromField(timeMs, best, worst) {
  if (timeMs == null || best == null || worst == null) return null;
  if (worst === best) return 100;
  const score = ((worst - timeMs) / (worst - best)) * 100;
  return Math.max(0, Math.min(100, score));
}

// Pour une épreuve (event_name + pool_length) donnée, va chercher en base le
// meilleur temps de CHAQUE fille déjà synchronisée sur cette épreuve, pour
// obtenir le temps le plus rapide et le plus lent du champ. On force le
// genre à "F" (et non le genre de la ligne d'origine, qui peut valoir "X"
// pour un relais mixte) car tous les graphiques ne doivent comparer que des
// résultats de filles entre eux, jamais de garçons.
async function fetchEventField(supabase, { eventName, poolLength }) {
  const { data } = await supabase
    .from("swim_results")
    .select("swimmer_id, time_ms")
    .eq("event_name", eventName)
    .eq("gender", "F")
    .eq("pool_length", poolLength)
    .not("time_ms", "is", null)
    .limit(1000);

  const bestBySwimmer = new Map();
  for (const row of data ?? []) {
    const current = bestBySwimmer.get(row.swimmer_id);
    if (current == null || row.time_ms < current) {
      bestBySwimmer.set(row.swimmer_id, row.time_ms);
    }
  }
  const times = [...bestBySwimmer.values()];
  if (times.length === 0) return null;
  return { best: Math.min(...times), worst: Math.max(...times), fieldSize: times.length };
}

// Construit les données du radar (une épreuve = un axe, score = percentile
// de la MPP de la nageuse) et de la courbe d'évolution (une épreuve = une
// série, un point par compétition nagée sur cette épreuve).
async function buildGraphData(supabase, mppRows, results) {
  const radarData = [];
  const trendSeries = [];
  const fieldCache = new Map();

  const validMpp = mppRows.filter((mpp) => mpp.time_ms != null && mpp.event_name);

  // 1er passage (parallèle) : une seule requête réseau par épreuve/bassin
  // distinct, toutes lancées en même temps plutôt qu'en attendant chacune
  // avant de lancer la suivante.
  const uniqueFields = new Map();
  for (const mpp of validMpp) {
    const poolLength = mpp.swim_competitions?.pool_length ?? mpp.pool_length;
    const cacheKey = `${mpp.event_name}-${mpp.gender}-${poolLength}`;
    if (!uniqueFields.has(cacheKey)) {
      uniqueFields.set(cacheKey, { eventName: mpp.event_name, poolLength });
    }
  }
  await Promise.all(
    [...uniqueFields.entries()].map(async ([cacheKey, { eventName, poolLength }]) => {
      fieldCache.set(cacheKey, await fetchEventField(supabase, { eventName, poolLength }));
    })
  );

  // 2e passage (en mémoire, aucun await) : construit radarData/trendSeries
  // dans le même ordre qu'avant à partir du cache maintenant complet.
  for (const mpp of validMpp) {
    const poolLength = mpp.swim_competitions?.pool_length ?? mpp.pool_length;
    const cacheKey = `${mpp.event_name}-${mpp.gender}-${poolLength}`;
    const field = fieldCache.get(cacheKey);
    if (!field) continue;

    const percentile = percentileFromField(mpp.time_ms, field.best, field.worst);
    if (percentile == null) continue;

    radarData.push({ label: mpp.event_name, percentile, fieldSize: field.fieldSize });

    const eventResults = results.filter((r) => {
      const rPoolLength = r.swim_competitions?.pool_length ?? r.pool_length;
      return r.event_name === mpp.event_name && r.gender === mpp.gender && rPoolLength === poolLength && r.time_ms != null;
    });
    const points = eventResults
      .filter((r) => r.swim_competitions?.competition_date)
      .map((r) => ({
        date: r.swim_competitions.competition_date,
        percentile: percentileFromField(r.time_ms, field.best, field.worst),
      }))
      .filter((p) => p.percentile != null);

    if (points.length > 0) {
      trendSeries.push({ label: mpp.event_name, points });
    }
  }

  return { radarData, trendSeries };
}

function GraphiqueTab({ swimmerLabel, radarData, trendSeries }) {
  if (!radarData || radarData.length === 0) {
    return (
      <div className="rounded-card bg-white p-6 text-center text-sm text-ink/50 shadow-sm">
        Pas encore assez de données synchronisées pour {swimmerLabel ?? "cette nageuse"} — reviens après
        quelques compétitions de plus.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-card bg-white p-5 shadow-sm">
        <p className="font-display text-sm uppercase tracking-tight text-navy">
          Profil par épreuve{swimmerLabel ? ` — ${swimmerLabel}` : ""}
        </p>
        <p className="mt-1 text-xs text-ink/50">
          100 = meilleur temps connu sur l'épreuve, 0 = le plus lent. L'écart entre deux épreuves reflète
          l'écart de temps réel dans le champ, pas juste le classement.
        </p>
        <SwimRadarChart data={radarData} />
      </div>

      {trendSeries.length > 0 && (
        <div className="rounded-card bg-white p-5 shadow-sm">
          <p className="font-display text-sm uppercase tracking-tight text-navy">Évolution dans la saison</p>
          <p className="mt-1 text-xs text-ink/50">
            Percentile obtenu à chaque compétition, épreuve par épreuve.
          </p>
          <div className="mt-3">
            <SwimPercentileTrendChart series={trendSeries} />
          </div>
        </div>
      )}
    </div>
  );
}

// Catégories FFN, déterminées UNIQUEMENT par l'année de naissance — jamais
// par une catégorie éventuellement renseignée ailleurs et qui pourrait être
// périmée (une nageuse change de catégorie chaque saison). Grille en
// vigueur pour la saison en cours : Avenirs (11 ans et moins), Benjamins
// (12-13 ans), Juniors (14-17 ans), Séniors (18-25 ans), l'âge étant compté
// au 1er janvier de la saison.
const SWIM_CATEGORIES = [
  { key: "avenir", label: "Avenirs", minAge: 0, maxAge: 11 },
  { key: "benjamin", label: "Benjamins", minAge: 12, maxAge: 13 },
  { key: "junior", label: "Juniors", minAge: 14, maxAge: 17 },
  { key: "senior", label: "Séniors", minAge: 18, maxAge: 25 },
];

function swimCategoryFromBirthYear(birthYear) {
  if (!birthYear) return null;
  const age = computeCurrentSeasonYear() - birthYear;
  return SWIM_CATEGORIES.find((c) => age >= c.minAge && age <= c.maxAge)?.key ?? null;
}

// Regroupe les épreuves déjà nagées par au moins une nageuse suivie, pour
// construire le sélecteur "nage" de l'onglet Suivi. Le bassin n'est ajouté
// au libellé que si la même épreuve existe pour plusieurs longueurs de
// bassin (sinon c'est juste du bruit visuel).
function buildNageOptions(rows) {
  const byKey = new Map();
  for (const r of rows ?? []) {
    if (!r.event_name || !r.gender || !r.pool_length) continue;
    const key = `${r.event_name}|${r.gender}|${r.pool_length}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        eventName: r.event_name,
        gender: r.gender,
        poolLength: r.pool_length,
        distanceM: r.distance_m,
        stroke: r.stroke,
      });
    }
  }

  const options = [...byKey.values()];
  const countByEventGender = new Map();
  for (const o of options) {
    const k = `${o.eventName}|${o.gender}`;
    countByEventGender.set(k, (countByEventGender.get(k) ?? 0) + 1);
  }

  return options
    .map((o) => ({
      ...o,
      label:
        countByEventGender.get(`${o.eventName}|${o.gender}`) > 1
          ? `${o.eventName} (${o.poolLength}m)`
          : o.eventName,
    }))
    .sort(
      (a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0) || (a.stroke ?? "").localeCompare(b.stroke ?? "")
    );
}

// Pour une épreuve donnée : le classement complet (meilleur temps de chaque
// FILLE ayant déjà nagé cette épreuve, tous clubs confondus, dans une des
// catégories sélectionnées) pour le nuage de points, + la progression de
// chaque nageuse SUIVIE (elle aussi filtrée par catégorie) pour la courbe
// d'évolution. Genre forcé à "F" (voir plus haut) : on ne compare jamais à
// des temps de garçons, même sur un relais mixte.
// Quand on arrive via l'icône graphique d'une performance précise
// (competitionId renseigné), le champ de comparaison et la position de
// chaque nageuse ne portent QUE sur cette compétition-là (son temps du
// jour, pas son record). Sans competitionId (accès direct par l'onglet
// Suivi), c'est le record de chacune, tous meetings confondus, comme
// avant.
async function buildSuiviData(supabase, nage, followedSwimmers, selectedCategories, competitionId) {
  let fieldQuery = supabase
    .from("swim_results")
    .select("swimmer_id, time_ms, swimmers(full_name, is_flagged, club, birth_year)")
    .eq("event_name", nage.eventName)
    .eq("gender", "F")
    .eq("pool_length", nage.poolLength)
    .not("time_ms", "is", null)
    .limit(1000);
  if (competitionId) {
    fieldQuery = fieldQuery.eq("competition_id", competitionId);
  }
  const { data: fieldRows } = await fieldQuery;

  // Une nageuse sans année de naissance connue reste affichée (catégorie
  // inconnue) plutôt que d'être silencieusement écartée par le filtre.
  const categoryAllowed = (birthYear) => {
    const cat = swimCategoryFromBirthYear(birthYear);
    return cat === null || selectedCategories.includes(cat);
  };

  const bestBySwimmer = new Map();
  for (const row of fieldRows ?? []) {
    if (!categoryAllowed(row.swimmers?.birth_year)) continue;
    const current = bestBySwimmer.get(row.swimmer_id);
    if (!current || row.time_ms < current.timeMs) {
      bestBySwimmer.set(row.swimmer_id, {
        swimmerId: row.swimmer_id,
        timeMs: row.time_ms,
        fullName: row.swimmers?.full_name,
        club: row.swimmers?.club,
        isFlagged: row.swimmers?.is_flagged,
      });
    }
  }

  const scatterPoints = [...bestBySwimmer.values()]
    .sort((a, b) => a.timeMs - b.timeMs)
    .map((s, i) => ({ ...s, rank: i + 1 }));

  const avgTime =
    scatterPoints.length > 0 ? scatterPoints.reduce((sum, s) => sum + s.timeMs, 0) / scatterPoints.length : null;
  const rank1Time = scatterPoints[0]?.timeMs ?? null;
  const rank3Time = scatterPoints[2]?.timeMs ?? null;

  const trendSeries = (
    await Promise.all(
      followedSwimmers
        .filter((sw) => categoryAllowed(sw.birth_year))
        .map(async (sw) => {
          const { data: rows } = await supabase
            .from("swim_results")
            .select("time_ms, swim_competitions(competition_date)")
            .eq("swimmer_id", sw.id)
            .eq("event_name", nage.eventName)
            .eq("gender", "F")
            .eq("pool_length", nage.poolLength)
            .not("time_ms", "is", null);

          const points = (rows ?? [])
            .filter((r) => r.swim_competitions?.competition_date)
            .map((r) => ({ date: r.swim_competitions.competition_date, time_ms: r.time_ms }))
            .sort((a, b) => new Date(a.date) - new Date(b.date));

          return points.length > 0 ? { label: sw.full_name, points } : null;
        })
    )
  ).filter(Boolean);

  return { scatterPoints, avgTime, rank1Time, rank3Time, trendSeries };
}

// Cases à cocher pour restreindre les graphiques à une ou plusieurs
// catégories d'âge FFN — utile pour ne comparer des nageuses qu'entre
// catégories comparables (comparer une Avenir à une Séniore n'a pas grand
// sens). Formulaire GET classique (cohérent avec le reste de l'app, pas de
// JS nécessaire), avec un bouton "Filtrer" à valider.
function CategoryFilter({ selectedCategories, selectedNageKey, competitionId }) {
  return (
    <form
      method="GET"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-white p-3 text-sm shadow-sm"
    >
      <input type="hidden" name="tab" value="suivi" />
      {selectedNageKey && <input type="hidden" name="nage" value={selectedNageKey} />}
      {competitionId && <input type="hidden" name="competition" value={competitionId} />}
      <span className="text-xs font-semibold uppercase tracking-wide text-ink/40">Catégories :</span>
      {SWIM_CATEGORIES.map((c) => (
        <label key={c.key} className="flex items-center gap-1.5 text-ink/70">
          <input
            type="checkbox"
            name="cat"
            value={c.key}
            defaultChecked={selectedCategories.includes(c.key)}
            className="h-4 w-4 rounded border-ink/30"
          />
          {c.label}
        </label>
      ))}
      <button
        type="submit"
        className="rounded-full bg-navy px-4 py-1.5 text-xs font-semibold text-white hover:bg-navy-light"
      >
        Filtrer
      </button>
    </form>
  );
}

// Bandeau de contexte affiché quand on arrive sur Suivi via l'icône
// graphique d'une performance — rappelle de quelle compétition viennent les
// nages proposées ci-dessous (le graphique, lui, reste basé sur tout
// l'historique).
function CompetitionBanner({ competitionInfo }) {
  if (!competitionInfo) return null;
  return (
    <div className="rounded-card bg-navy px-4 py-2.5 text-sm text-white">
      Nages proposées pour <span className="font-semibold">{competitionInfo.city ?? competitionInfo.name}</span>
      {competitionInfo.competition_date
        ? ` — ${formatDate(competitionInfo.competition_date, { weekday: false })}`
        : ""}
    </div>
  );
}

function SuiviTab({
  nageOptions,
  selectedNage,
  scatterPoints,
  avgTime,
  rank1Time,
  rank3Time,
  trendSeries,
  selectedCategories,
  competitionInfo,
  competitionId,
  emptyMessage,
}) {
  if (nageOptions.length === 0) {
    return (
      <div className="space-y-4">
        <CompetitionBanner competitionInfo={competitionInfo} />
        <CategoryFilter
          selectedCategories={selectedCategories}
          selectedNageKey={selectedNage?.key}
          competitionId={competitionId}
        />
        <div className="rounded-card bg-white p-6 text-center text-sm text-ink/50 shadow-sm">
          {emptyMessage ??
            "Aucune performance synchronisée pour tes nageuses suivies pour l'instant — reviens après quelques compétitions de plus."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <CompetitionBanner competitionInfo={competitionInfo} />
      <CategoryFilter
        selectedCategories={selectedCategories}
        selectedNageKey={selectedNage?.key}
        competitionId={competitionId}
      />

      <div className="flex flex-wrap gap-2">
        {nageOptions.map((o) => (
          <Link
            key={o.key}
            href={`/natation?tab=suivi&nage=${encodeURIComponent(o.key)}${
              competitionId ? `&competition=${competitionId}` : ""
            }${selectedCategories.map((c) => `&cat=${encodeURIComponent(c)}`).join("")}`}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              o.key === selectedNage?.key ? "bg-cardinal text-white" : "bg-white text-ink/50 hover:text-ink"
            }`}
          >
            {o.label}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card bg-white p-5 shadow-sm">
          <p className="font-display text-sm uppercase tracking-tight text-navy">
            Positionnement — {selectedNage?.label}
          </p>
          <p className="mt-1 text-xs text-ink/50">
            Chaque point = la meilleure performance d'une nageuse sur cette épreuve. En rouge, tes nageuses
            suivies.
          </p>
          <div className="mt-3">
            <SwimScatterChart points={scatterPoints} />
          </div>
        </div>

        <div className="rounded-card bg-white p-5 shadow-sm">
          <p className="font-display text-sm uppercase tracking-tight text-navy">
            Évolution — {selectedNage?.label}
          </p>
          <p className="mt-1 text-xs text-ink/50">
            Temps au fil de la saison, avec la moyenne du champ et les temps des N°1 et N°3.
          </p>
          <div className="mt-3">
            <SwimTimeTrendChart
              series={trendSeries}
              referenceLines={[
                avgTime != null ? { label: "Moyenne", time_ms: avgTime, color: "#0B2545", dashed: true } : null,
                rank1Time != null ? { label: "N°1", time_ms: rank1Time, color: "#E08E1D", dashed: true } : null,
                rank3Time != null ? { label: "N°3", time_ms: rank3Time, color: "#1E88C7", dashed: true } : null,
              ].filter(Boolean)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MPA — Meilleures Performances Actuelles
// Les meilleurs temps (records) de TOUTES les nageuses présentes dans notre
// base (swim_results / swim_relay_teams), par épreuve et par bassin — donc
// uniquement des nageuses encore actives dans les saisons synchronisées,
// pas les records historiques. Individuel : filles uniquement. Relais :
// Dames ou Mixtes uniquement. Par défaut on n'affiche que le record de
// chaque épreuve ; +/− déplie les suivants (top 10).
// ---------------------------------------------------------------------------
const MPA_TOP_N = 10;

// Catégories officielles FFN pour la MPA (âge sportif = année de fin de
// saison − année de naissance). Séniors : 19 ans et plus, sans plafond.
const MPA_CATEGORIES = [
  { key: "avenir", label: "Avenirs (U11)", minAge: 0, maxAge: 11 },
  { key: "benjamin", label: "Benjamins (U13)", minAge: 12, maxAge: 13 },
  { key: "junior", label: "Juniors (U18)", minAge: 14, maxAge: 18 },
  { key: "senior", label: "Séniors", minAge: 19, maxAge: Infinity },
];

function mpaCategoryFromBirthYear(birthYear) {
  if (!birthYear) return null;
  const age = computeCurrentSeasonYear() - birthYear;
  return MPA_CATEGORIES.find((c) => age >= c.minAge && age <= c.maxAge)?.key ?? null;
}

// "12-13 ans · nées 2013-2014" pour l'infobulle des pastilles.
function mpaCategoryHint(c) {
  const season = computeCurrentSeasonYear();
  const ages = c.maxAge === Infinity ? `${c.minAge} ans et +` : c.minAge === 0 ? `${c.maxAge} ans et −` : `${c.minAge}-${c.maxAge} ans`;
  const youngest = season - c.minAge;
  const oldest = c.maxAge === Infinity ? null : season - c.maxAge;
  const years = oldest == null ? `nées en ${youngest} et avant` : c.minAge === 0 ? `nées en ${oldest} et après` : `nées ${oldest}-${youngest}`;
  return `${ages} · ${years}`;
}

// Distance d'un relais = distance de chaque relayeuse (4x50 -> 50), pour partager le filtre « distance ».
function relayLegDistance(eventName) {
  const m = (eventName ?? "").match(/^(\d+)\s*x\s*(\d+)/i);
  return m ? parseInt(m[2], 10) : null;
}

// --- Clubs du Rhône (annuaire du comité départemental : rhone.auvergnerhonealpes-natation.fr/clubs/).
// La liste vit dans la table multisports.swim_clubs_rhone (supabase/9-swim-clubs-rhone.sql) : on y ajoute un club
// ou un autre nom (alias) sans toucher au code. Cette liste intégrée ne sert que tant que la table est vide ou absente.
const RHONE_CLUBS_DEFAULT = [
  "Cercle Aquatique Lyon Métropole", "Les Crocos de l'Archipel", "Club Vaudais Natation", "Sauveteurs Givors", "Team A.B Lyon",
  "Triton Club Belleville", "Ujs La Mulatière Natation", "Usol Vaugneray", "Vienne Condrieu Olympique", "Villeurbanne Natation",
  "SAL St-Priest Natation", "Rillieux Natation", "RC Bron Décines Natation", "Patronage Laïque d'Oullins",
  "Nat Villefranche En Beaujolais", "Lyon Rhône Water Polo", "A.S. Grezieu La Varenne", "Aqua Synchro Lyon", "Aquatic Club Fidesien",
  "AS Caluire", "CA Des Pierres Dorées", "Cascol Natation", "Chassieu Natation", "CMO Vénissieux", "Cn Du Pays Mornantais",
  "CN Tarare", "Lyon Natation Métropole", "Lyon Plongeon Club", "A.S Mure Natation",
];

const CLUB_STOPWORDS = new Set(["de", "du", "des", "la", "le", "les", "d", "l", "et", "en", "sur", "a", "au", "aux"]);

// Nom de club -> mots comparables : sans accents, majuscules, ponctuation ni petits mots ; « natation » = « nat »,
// « saint » = « st » (les noms de la FFN et du comité ne s'écrivent pas toujours pareil).
function clubTokens(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((t) => (t === "natation" ? "nat" : t === "saint" ? "st" : t === "sainte" ? "ste" : t))
    .filter((t) => !CLUB_STOPWORDS.has(t));
}

// Un club est « du Rhône » si son identifiant FFN figure dans la liste, ou si tous les mots d'un nom de la liste
// (au moins deux) se retrouvent dans son nom. Ex. « SAUVETEURS DE GIVORS NATATION » correspond à « Sauveteurs Givors ».
function makeRhoneMatcher(rows) {
  const entries = rows.map((r) => ({ tokens: clubTokens(r.name), ffn: r.ffn_club_id ?? null }));
  const ffnIds = new Set(entries.map((e) => e.ffn).filter(Boolean));
  const named = entries.filter((e) => e.tokens.length >= 2);
  return (clubName, ffnClubId) => {
    if (ffnClubId && ffnIds.has(ffnClubId)) return true;
    const tokens = new Set(clubTokens(clubName));
    if (tokens.size === 0) return false;
    return named.some((e) => e.tokens.every((t) => tokens.has(t)));
  };
}

// Supabase plafonne chaque requête à 1000 lignes. Plutôt que de paginer l'une
// après l'autre (un aller-retour réseau par page = lent), on compte d'abord
// les lignes puis on lance toutes les pages EN PARALLÈLE.
const MPA_PAGE_SIZE = 1000;
async function fetchAllRows(supabase, table, columns, applyFilters = (q) => q, orderBy = ["id"]) {
  const { count, error: countError } = await applyFilters(
    supabase.from(table).select(orderBy[0], { count: "exact", head: true })
  );
  if (countError) return { rows: [], error: countError };
  const pageCount = Math.ceil((count ?? 0) / MPA_PAGE_SIZE);
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, i) => {
      let q = applyFilters(supabase.from(table).select(columns));
      orderBy.forEach((col) => (q = q.order(col, { ascending: true })));
      return q.range(i * MPA_PAGE_SIZE, (i + 1) * MPA_PAGE_SIZE - 1);
    })
  );
  const rows = [];
  let error = null;
  pages.forEach((res, i) => {
    if (res.error) error = error ?? res.error;
    else {
      rows.push(...(res.data ?? []));
      // Page non-finale incomplète : la limite de lignes du projet est < 1000.
      if (i < pageCount - 1 && (res.data?.length ?? 0) < MPA_PAGE_SIZE) {
        error = error ?? { message: "limite de lignes Supabase inférieure à 1000" };
      }
    }
  });
  return { rows, error };
}

async function buildMpaData(supabase, { cats: selectedCats, yearRange = null, dist = 50, pool: poolFilter = 25, clubOnly, rhoneOnly = false, competitionId, swimmerId }) {
  // Sans filtre (null) tout passe, y compris une année de naissance inconnue ;
  // avec un filtre, l'année doit exister et tomber dans une catégorie choisie.
  // Catégorie spécifique : plage d'années de naissance (début et fin incluses), comme sur le site de la FFN.
  // Sinon : catégories standards cochées ; sans filtre, tout passe (y compris une année inconnue).
  const yearAllowed = (y) => {
    if (yearRange) return y != null && y >= yearRange.from && y <= yearRange.to;
    if (!selectedCats) return true;
    return selectedCats.includes(mpaCategoryFromBirthYear(y));
  };
  // Pour proposer les bonnes valeurs : années de naissance présentes et distances du bassin choisi.
  const birthYearsSeen = new Set();
  const distancesSeen = new Set();

  // Colonnes minimales, SANS jointures imbriquées PostgREST (lentes sur des
  // milliers de lignes) : nageuses, compétitions et relayeuses sont chargées
  // à part (petites tables) et rattachées en mémoire.
  const none = { rows: [], error: null };
  const [indiv, relays, legsRes, swimmersRes, compsRes, partResultsRes, partTeamsRes, rhoneRes] = await Promise.all([
    fetchAllRows(
      supabase,
      "swim_results",
      "id, swimmer_id, competition_id, event_name, stroke, distance_m, pool_length, time_ms, points",
      (q) => q.eq("gender", "F").not("time_ms", "is", null)
    ),
    fetchAllRows(
      supabase,
      "swim_relay_teams",
      "id, competition_id, event_name, gender, club, ffn_club_id, team_time_ms, points",
      (q) => q.in("gender", ["F", "X"]).not("team_time_ms", "is", null)
    ),
    fetchAllRows(supabase, "swim_relay_legs", "relay_team_id, position, swimmer_id", (q) => q, [
      "relay_team_id",
      "position",
    ]),
    fetchAllRows(supabase, "swimmers", "id, full_name, club, ffn_club_id, birth_year"),
    fetchAllRows(supabase, "swim_competitions", "id, pool_length, name, city, competition_date"),
    // Participantes d'une compétition (filtre « participantes à ») : TOUTES les
    // lignes de la compétition, filles ou garçons (les garçons comptent pour
    // les relais mixtes), et ses équipes de relais pour en lire les relayeurs.
    competitionId
      ? fetchAllRows(supabase, "swim_results", "swimmer_id", (q) => q.eq("competition_id", competitionId))
      : Promise.resolve(none),
    competitionId
      ? fetchAllRows(supabase, "swim_relay_teams", "id", (q) => q.eq("competition_id", competitionId))
      : Promise.resolve(none),
    // Clubs du Rhône (table facultative : si elle manque ou est vide, la liste intégrée prend le relais).
    fetchAllRows(supabase, "swim_clubs_rhone", "id, name, ffn_club_id"),
  ]);

  const swimmerById = new Map(swimmersRes.rows.map((w) => [w.id, w]));
  const poolByComp = new Map(compsRes.rows.map((c) => [c.id, c.pool_length]));
  const legsByTeam = new Map();
  for (const l of legsRes.rows) {
    if (!legsByTeam.has(l.relay_team_id)) legsByTeam.set(l.relay_team_id, []);
    legsByTeam.get(l.relay_team_id).push({ ...l, swimmers: swimmerById.get(l.swimmer_id) ?? null });
  }

  // Club de la nageuse suivie (filtre « mon club ») : on compare l'identifiant
  // FFN du club, à défaut le nom.
  const mySwimmer = swimmerById.get(swimmerId) ?? null;
  const clubLabel = mySwimmer?.club ?? null;
  const normName = (v) => String(v ?? "").trim().toLowerCase();
  const sameClub = (ffnClubId, clubName) =>
    !!mySwimmer &&
    (mySwimmer.ffn_club_id && ffnClubId
      ? mySwimmer.ffn_club_id === ffnClubId
      : normName(clubName) === normName(mySwimmer.club));
  const clubActive = !!clubOnly && !!mySwimmer;

  // Filtre « clubs du Rhône » + liste des clubs écartés (pour repérer un club du Rhône mal reconnu).
  const rhoneRows = !rhoneRes.error && rhoneRes.rows.length > 0 ? rhoneRes.rows : RHONE_CLUBS_DEFAULT.map((name) => ({ name }));
  const isRhoneClub = makeRhoneMatcher(rhoneRows);
  const excludedClubs = new Set();

  // Nageuses ayant participé à la compétition choisie. Elles ne servent qu'à
  // restreindre QUI apparaît : les temps restent leurs meilleurs temps toutes
  // compétitions confondues.
  const competitions = compsRes.rows
    .filter((c) => c.competition_date)
    .sort((a, b) => b.competition_date.localeCompare(a.competition_date))
    .map((c) => ({
      value: c.id,
      label: `${c.competition_date.split("-").reverse().join("/")} — ${c.name}${c.city ? ` (${c.city})` : ""}`,
    }));
  let participants = null;
  if (competitionId && competitions.some((c) => c.value === competitionId)) {
    participants = new Set(partResultsRes.rows.map((r) => r.swimmer_id));
    partTeamsRes.rows.forEach((t) => (legsByTeam.get(t.id) ?? []).forEach((l) => participants.add(l.swimmer_id)));
  }

  // --- Individuel : meilleur temps de chaque nageuse par épreuve + bassin
  const bestBySwimmerEvent = new Map();
  for (const r of indiv.rows) {
    const pool = poolByComp.get(r.competition_id) ?? r.pool_length ?? "?";
    const w = swimmerById.get(r.swimmer_id);
    if (w?.birth_year) birthYearsSeen.add(w.birth_year);
    if (Number(pool) === poolFilter && r.distance_m != null) distancesSeen.add(r.distance_m);
    const rhoneOk = isRhoneClub(w?.club, w?.ffn_club_id);
    if (!rhoneOk && w?.club) excludedClubs.add(w.club);
    if (rhoneOnly && !rhoneOk) continue;
    // Bassin (25 m ou 50 m) et distance : filtres de la page (par défaut 25 m et 50 m).
    if (Number(pool) !== poolFilter) continue;
    if (dist !== "all" && r.distance_m !== dist) continue;
    if (participants && !participants.has(r.swimmer_id)) continue;
    if (clubActive && !sameClub(w?.ffn_club_id, w?.club)) continue;
    r.swimmers = swimmerById.get(r.swimmer_id) ?? null;
    const key = `${pool}|${r.distance_m}|${r.stroke}|${r.swimmer_id}`;
    const cur = bestBySwimmerEvent.get(key);
    if (
      !cur ||
      r.time_ms < cur.time_ms ||
      (r.time_ms === cur.time_ms && cur.points == null && r.points != null)
    ) {
      bestBySwimmerEvent.set(key, { ...r, pool });
    }
  }

  const individualByPool = {};
  for (const r of bestBySwimmerEvent.values()) {
    if (!yearAllowed(r.swimmers?.birth_year ?? null)) continue;
    const eventKey = `${r.distance_m}|${r.stroke}|${r.event_name}`;
    ((individualByPool[r.pool] ??= {})[eventKey] ??= []).push({
      id: r.id,
      eventName: r.event_name,
      distance: r.distance_m ?? 0,
      stroke: r.stroke ?? "",
      timeMs: r.time_ms,
      points: r.points,
      name: r.swimmers?.full_name ?? "—",
      birthYear: r.swimmers?.birth_year ?? null,
      club: r.swimmers?.club ?? "",
    });
  }

  // --- Relais : une équipe = un temps ; on écarte les doublons (mêmes
  // relayeuses, ex. séries + finales) en gardant le meilleur temps.
  const bestByLineup = new Map();
  for (const t of relays.rows) {
    const legs = legsByTeam.get(t.id) ?? [];
    const pool = poolByComp.get(t.competition_id) ?? "?";
    legs.forEach((l) => { if (l.swimmers?.birth_year) birthYearsSeen.add(l.swimmers.birth_year); });
    const rhoneOk = isRhoneClub(t.club, t.ffn_club_id);
    if (!rhoneOk && t.club) excludedClubs.add(t.club);
    if (rhoneOnly && !rhoneOk) continue;
    const legDistance = relayLegDistance(t.event_name);
    if (Number(pool) === poolFilter && legDistance != null) distancesSeen.add(legDistance);
    if (Number(pool) !== poolFilter) continue;
    if (dist !== "all" && legDistance !== dist) continue;
    const lineup = legs.map((l) => l.swimmer_id).sort().join(",") || t.id;
    const key = `${pool}|${t.event_name}|${t.gender}|${lineup}`;
    const cur = bestByLineup.get(key);
    if (!cur || t.team_time_ms < cur.team_time_ms) {
      bestByLineup.set(key, { ...t, pool, legs });
    }
  }

  const relayByPool = {};
  for (const t of bestByLineup.values()) {
    if (clubActive && !sameClub(t.ffn_club_id, t.club)) continue;
    if (participants && (t.legs.length === 0 || !t.legs.every((l) => participants.has(l.swimmer_id)))) continue;
    // Avec un filtre actif, toutes les relayeuses doivent être dans les
    // années choisies (une année inconnue ne peut pas correspondre).
    if (selectedCats && !t.legs.every((l) => yearAllowed(l.swimmers?.birth_year ?? null))) continue;
    const eventKey = `${t.event_name}|${t.gender}`;
    ((relayByPool[t.pool] ??= {})[eventKey] ??= []).push({
      id: t.id,
      eventName: t.event_name,
      gender: t.gender,
      timeMs: t.team_time_ms,
      points: t.points,
      club: t.club ?? "",
      members: t.legs.map((l) => ({
        name: l.swimmers?.full_name ?? "—",
        birthYear: l.swimmers?.birth_year ?? null,
      })),
    });
  }

  const sortTop = (list) =>
    list.sort((a, b) => a.timeMs - b.timeMs).slice(0, MPA_TOP_N);

  const pools = [...new Set([...Object.keys(individualByPool), ...Object.keys(relayByPool)])].sort(
    (a, b) => Number(a) - Number(b)
  );

  const sections = pools.map((pool) => {
    const individual = Object.values(individualByPool[pool] ?? {})
      .map((rows) => ({ title: rows[0].eventName, distance: rows[0].distance, stroke: rows[0].stroke, rows: sortTop(rows) }))
      .sort((a, b) => a.distance - b.distance || a.stroke.localeCompare(b.stroke));

    const relay = Object.values(relayByPool[pool] ?? {})
      .map((rows) => ({
        title: `${rows[0].eventName} ${GENDER_LABELS[rows[0].gender] ?? ""}`.trim(),
        total: relayEventTotalDistance(rows[0].eventName),
        gender: rows[0].gender,
        rows: sortTop(rows),
      }))
      .sort((a, b) => a.total - b.total || a.title.localeCompare(b.title) || a.gender.localeCompare(b.gender));

    return { pool, individual, relay };
  });

  return {
    sections,
    competitions,
    clubLabel,
    availableYears: [...birthYearsSeen].sort((a, b) => a - b),
    availableDistances: [...distancesSeen].sort((a, b) => a - b),
    excludedClubs: [...excludedClubs].sort((a, b) => a.localeCompare(b, "fr")),
    error:
      [indiv, relays, legsRes, swimmersRes, compsRes, partResultsRes, partTeamsRes]
        .map((r) => r.error?.message)
        .find(Boolean) ?? null,
  };
}

// État des filtres MPA dans l'URL : cat (catégories standards) OU mode=spec + yfrom / yto (plage d'années de
// naissance), dist (distance, 50 par défaut, "all" = toutes), pool (bassin, 25 par défaut), club=1 (mon club),
// rhone=1 (clubs du Rhône), comp (compétition dont on garde les participantes). Seules les valeurs non standard
// sont écrites.
function mpaHref(swimmerId, { cats = null, spec = false, yfrom = null, yto = null, dist = 50, pool = 25, club = false, rhone = false, comp = null } = {}) {
  const parts = [];
  if (spec) {
    parts.push("mode=spec");
    if (yfrom) parts.push(`yfrom=${yfrom}`);
    if (yto) parts.push(`yto=${yto}`);
  } else if (cats && cats.length > 0) {
    parts.push(`cat=${cats.join(",")}`);
  }
  if (dist !== 50) parts.push(`dist=${dist}`);
  if (pool !== 25) parts.push(`pool=${pool}`);
  if (club) parts.push("club=1");
  if (rhone) parts.push("rhone=1");
  if (comp) parts.push(`comp=${comp}`);
  return `/natation?tab=performances&view=mpa&swimmer=${swimmerId ?? ""}${parts.map((p) => `&${p}`).join("")}`;
}

const titleCase = (v) => String(v ?? "").toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());

// Filtres MPA. Deux onglets comme sur le site de la FFN :
//  - Catégories standards : Avenirs / Benjamins / Juniors / Séniors. Par défaut tout est sélectionné ; un clic quand tout
//    est sélectionné ne garde que celle-ci, les clics suivants ajoutent/retirent (retirer la dernière revient à « Toutes »).
//  - Catégories spécifiques : « De [année de naissance] à [année de naissance] » + bouton ok (formulaire sans JavaScript).
// Puis distance (50 m par défaut) et bassin (25 m par défaut), club, clubs du Rhône, et « Participantes à » (ne garde que
// les nageuses de cette compétition, sans réduire leurs résultats à cette compétition).
function MpaFilters({ swimmerId, state, competitions, clubLabel, availableYears, availableDistances, excludedClubs }) {
  const { cats: selectedCats, spec, yfrom, yto, dist, pool, club, rhone, comp } = state;
  const season = computeCurrentSeasonYear();
  const toggleCat = (key) => {
    if (!selectedCats) return [key];
    const next = selectedCats.includes(key) ? selectedCats.filter((k) => k !== key) : [...selectedCats, key];
    return MPA_CATEGORIES.map((c) => c.key).filter((k) => next.includes(k));
  };
  const chip = (active) =>
    `rounded-full px-3 py-1 text-xs font-semibold ${
      active ? "bg-navy text-white" : "bg-sand text-ink/50 hover:text-ink"
    }`;
  const tab = (active) =>
    `rounded-lg px-4 py-1.5 text-xs font-semibold ${active ? "bg-white text-lagoon shadow-sm" : "text-ink/50 hover:text-ink"}`;
  const distances = [...new Set([...availableDistances, ...(typeof dist === "number" ? [dist] : [])])].sort((a, b) => a - b);

  // Années proposées dans « De / à » : celles présentes en base, de la plus ancienne à la plus récente (+ les valeurs choisies).
  const years = [...new Set([...availableYears, ...(yfrom ? [yfrom] : []), ...(yto ? [yto] : [])])].sort((a, b) => a - b);
  const fromValue = yfrom ?? years[0];
  const toValue = yto ?? years[years.length - 1];
  const yearLabel = (y) => `${y} (${season - y} ans)`;
  // Les autres filtres voyagent en champs cachés : le formulaire « ok » ne les perd pas.
  const hiddenParams = [
    ...new URL(mpaHref(swimmerId, { ...state, spec: true, yfrom: null, yto: null }), "http://local").searchParams.entries(),
  ];

  return (
    <div className="space-y-2 rounded-card bg-white p-3 shadow-sm">
      <div className="inline-flex gap-1 rounded-xl bg-sand p-1">
        <Link href={mpaHref(swimmerId, { ...state, spec: false, yfrom: null, yto: null })} className={tab(!spec)}>
          Catégories standards
        </Link>
        <Link href={mpaHref(swimmerId, { ...state, spec: true })} className={tab(spec)}>
          Catégories spécifiques
        </Link>
      </div>

      {!spec ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink/50">Catégorie</span>
          <Link href={mpaHref(swimmerId, { ...state, cats: null })} className={chip(!selectedCats)}>
            Toutes
          </Link>
          {MPA_CATEGORIES.map((c) => (
            <Link
              key={c.key}
              href={mpaHref(swimmerId, { ...state, cats: toggleCat(c.key) })}
              title={mpaCategoryHint(c)}
              className={chip(!!selectedCats && selectedCats.includes(c.key))}
            >
              {c.label}
            </Link>
          ))}
        </div>
      ) : (
        <form action="/natation" method="get" className="flex flex-wrap items-center gap-2 rounded-xl bg-sand/70 p-2">
          {hiddenParams.map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label htmlFor="mpa-yfrom" className="text-xs font-semibold text-ink/60">De :</label>
          <select id="mpa-yfrom" name="yfrom" defaultValue={fromValue} className="rounded-lg border border-ink/10 bg-white px-2 py-1.5 text-xs font-semibold text-navy">
            {years.map((y) => (
              <option key={y} value={y}>{yearLabel(y)}</option>
            ))}
          </select>
          <label htmlFor="mpa-yto" className="text-xs font-semibold text-ink/60">à :</label>
          <select id="mpa-yto" name="yto" defaultValue={toValue} className="rounded-lg border border-ink/10 bg-white px-2 py-1.5 text-xs font-semibold text-navy">
            {years.map((y) => (
              <option key={y} value={y}>{yearLabel(y)}</option>
            ))}
          </select>
          <span className="text-[11px] text-ink/40">année de naissance</span>
          <button type="submit" className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">ok</button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ink/50">Distance</span>
        <Link href={mpaHref(swimmerId, { ...state, dist: "all" })} className={chip(dist === "all")}>
          Toutes
        </Link>
        {distances.map((d) => (
          <Link key={d} href={mpaHref(swimmerId, { ...state, dist: d })} className={chip(dist === d)}>
            {d} m
          </Link>
        ))}
        <span className="ml-2 text-xs font-semibold text-ink/50">Bassin</span>
        {[25, 50].map((b) => (
          <Link key={b} href={mpaHref(swimmerId, { ...state, pool: b })} className={chip(pool === b)}>
            {b} m
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {clubLabel && (
          <Link
            href={mpaHref(swimmerId, { ...state, club: !club })}
            aria-pressed={club}
            title={club ? "Cliquer pour afficher tous les clubs" : "Cliquer pour ne garder que ce club"}
            className={chip(club)}
          >
            {club ? "✓ " : ""}
            {titleCase(clubLabel)}
          </Link>
        )}
        <Link
          href={mpaHref(swimmerId, { ...state, rhone: !rhone })}
          aria-pressed={rhone}
          title={rhone ? "Cliquer pour afficher tous les clubs" : "Ne garder que les clubs du Rhône (liste du comité départemental)"}
          className={chip(rhone)}
        >
          {rhone ? "✓ " : ""}Clubs du Rhône
        </Link>
        <span className="text-xs font-semibold text-ink/50">Participantes à</span>
        <UrlSelect
          options={competitions}
          value={comp ?? ""}
          basePath={`${mpaHref(swimmerId, { ...state, comp: null })}&`}
          param="comp"
          emptyLabel="Toutes les compétitions"
          ariaLabel="Ne garder que les nageuses ayant participé à une compétition"
        />
      </div>

      {/* Contrôle : clubs écartés par le filtre « Rhône » (pour repérer un club du Rhône mal reconnu) */}
      {rhone && excludedClubs.length > 0 && (
        <details className="text-[11px] text-ink/50">
          <summary className="cursor-pointer select-none">{excludedClubs.length} clubs hors Rhône masqués : vérifier</summary>
          <p className="mt-1 max-h-32 overflow-y-auto leading-relaxed">{excludedClubs.join(" · ")}</p>
          <p className="mt-1">Un club du Rhône figure dans cette liste ? Ajoutez son nom dans la table swim_clubs_rhone (Supabase).</p>
        </details>
      )}
    </div>
  );
}

function MpaToggle({ count }) {
  return (
    <span className="select-none rounded-full bg-lagoon-light px-2 py-0.5 text-xs font-semibold text-lagoon">
      <span className="group-open:hidden">+ {count}</span>
      <span className="hidden group-open:inline">− {count}</span>
    </span>
  );
}

function MpaIndividualRow({ e, record, trailing }) {
  return (
    <>
      <span className={`w-24 shrink-0 text-right font-display text-lg ${record ? "text-cardinal" : "text-navy"}`}>
        {msToSwimTime(e.timeMs)}
      </span>
      <span className={`min-w-0 flex-1 truncate ${record ? "font-semibold text-ink" : "text-ink/80"}`}>{e.name}</span>
      <span className="w-12 shrink-0 text-xs text-ink/50">{e.birthYear ?? "—"}</span>
      <span className="hidden w-40 shrink-0 truncate text-xs text-ink/50 sm:block">{e.club}</span>
      <span className="w-12 shrink-0 text-right text-xs italic text-lagoon">{e.points ? `${e.points}p` : ""}</span>
      {trailing}
    </>
  );
}

function MpaRelayRow({ e, record, trailing }) {
  return (
    <>
      <span className={`w-24 shrink-0 text-right font-display text-lg ${record ? "text-cardinal" : "text-navy"}`}>
        {msToSwimTime(e.timeMs)}
      </span>
      <span className={`min-w-0 flex-1 truncate ${record ? "font-semibold text-ink" : "text-ink/80"}`}>{e.club || "—"}</span>
      <span className="w-12 shrink-0 text-right text-xs italic text-lagoon">{e.points ? `${e.points}p` : ""}</span>
      {trailing}
      <span className="w-full pl-24 text-xs text-ink/50">
        {e.members.map((m, i) => (
          <span key={i}>
            {i > 0 ? " · " : ""}
            {m.name}
            {m.birthYear ? ` (${m.birthYear})` : ""}
          </span>
        ))}
      </span>
    </>
  );
}

// Un groupe = une épreuve : bandeau titre, puis le record (ligne visible) ;
// si d'autres temps existent, +/− déplie les suivants (jusqu'à 4).
function MpaEventGroup({ title, rows, Row }) {
  const [first, ...rest] = rows;
  const rowClass = "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm";
  // Colonne de fin de largeur fixe sur TOUTES les lignes (le bouton +/− n'est
  // que sur le record) : sinon les colonnes année/club se décalent au dépliage.
  const slot = (content) => <span className="flex w-14 shrink-0 justify-end">{content}</span>;
  return (
    <div>
      <p className="bg-sand px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink/60">{title}</p>
      {rest.length === 0 ? (
        <div className={`${rowClass} bg-lagoon-light/40`}>
          <Row e={first} record trailing={slot(null)} />
        </div>
      ) : (
        <details className="group bg-white">
          <summary className={`${rowClass} cursor-pointer list-none bg-lagoon-light/40 [&::-webkit-details-marker]:hidden`}>
            <Row e={first} record trailing={slot(<MpaToggle count={rest.length} />)} />
          </summary>
          {rest.map((e, i) => (
            <div key={e.id} className={`${rowClass} ${i % 2 === 0 ? "bg-white" : "bg-lagoon-light/20"}`}>
              <Row e={e} trailing={slot(null)} />
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function MpaTab({ sections, error }) {
  const hasData = sections.some((s) => s.individual.length > 0 || s.relay.length > 0);
  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-card bg-cardinal-light p-3 text-xs text-cardinal-dark">
          Lecture partielle des données ({error}).
        </p>
      )}
      {!hasData && (
        <p className="rounded-card bg-white p-6 text-sm text-ink/50 shadow-sm">
          Aucune performance pour cette sélection.
        </p>
      )}
      {sections.map(({ pool, individual, relay }) => (
        <div key={pool} className="overflow-hidden rounded-card shadow-sm">
          <div className="bg-navy px-4 py-2 text-white">
            <p className="font-display text-sm uppercase tracking-tight">Meilleures Performances Actuelles (MPA)</p>
            <p className="text-xs opacity-70">Bassin : {pool} mètres</p>
          </div>
          <div>
            {individual.map((g) => (
              <MpaEventGroup key={`i-${g.title}`} title={g.title} rows={g.rows} Row={MpaIndividualRow} />
            ))}
            {relay.length > 0 && (
              <p className="bg-navy/90 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-white">Relais</p>
            )}
            {relay.map((g) => (
              <MpaEventGroup key={`r-${g.title}`} title={g.title} rows={g.rows} Row={MpaRelayRow} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function NatationPage({ searchParams }) {
  const supabase = createClient();

  const tab =
    searchParams?.tab === "participants" ? "participants" : searchParams?.tab === "suivi" ? "suivi" : "performances";
  const view =
    searchParams?.view === "all"
      ? "all"
      : searchParams?.view === "relay"
      ? "relay"
      : searchParams?.view === "mpa"
      ? "mpa"
      : searchParams?.view === "graph"
      ? "graph"
      : "mpp";

  const { data: sport } = await supabase
    .from("sports")
    .select("id, name")
    .eq("slug", "natation")
    .maybeSingle();

  const { data: assignments } = sport
    ? await supabase
        .from("participant_sports")
        .select("*, participants(id, first_name)")
        .eq("sport_id", sport.id)
    : { data: [] };

  let performancesContent = null;
  let participantsContent = null;
  let suiviContent = null;
  let swimmerOptions = [];
  let selectedSwimmerId = null;
  let mpaFilter = null;

  if (tab === "performances") {
    const defaultPs = (assignments ?? []).find((a) => a.participant_id);
    let defaultSwimmer = null;
    if (defaultPs?.participant_id) {
      const { data } = await supabase
        .from("swimmers")
        .select("*")
        .eq("participant_id", defaultPs.participant_id)
        .maybeSingle();
      defaultSwimmer = data;
    }

    const { data: followedSwimmers } = await supabase
      .from("swimmers")
      .select("*")
      .eq("is_flagged", true)
      .order("full_name");

    if (defaultSwimmer) {
      swimmerOptions.push({
        id: defaultSwimmer.id,
        label: defaultPs.participants?.first_name ?? defaultSwimmer.full_name,
      });
    }
    (followedSwimmers ?? []).forEach((s) => {
      if (!swimmerOptions.find((o) => o.id === s.id)) {
        swimmerOptions.push({ id: s.id, label: s.full_name });
      }
    });

    selectedSwimmerId =
      searchParams?.swimmer || defaultSwimmer?.id || swimmerOptions[0]?.id || null;

    let results = [];
    let mppRows = [];
    const meetRowsByKey = {};
    const relayFieldByKey = {};

    // Catégories sélectionnées pour la MPA (absent = toutes).
    const catParam = Array.isArray(searchParams?.cat) ? searchParams.cat.join(",") : searchParams?.cat;
    const parsedCats = (catParam ?? "").split(",").filter((k) => MPA_CATEGORIES.some((c) => c.key === k));
    const selectedCats = parsedCats.length > 0 ? [...new Set(parsedCats)] : null;

    if (view === "mpa") {
      const clubOnly = searchParams?.club === "1";
      const rhoneOnly = searchParams?.rhone === "1";
      // Catégorie spécifique : plage d'années de naissance (début / fin, échangées si inversées).
      const spec = searchParams?.mode === "spec";
      const yearParam = (v) => {
        const n = parseInt(Array.isArray(v) ? v[0] : v, 10);
        return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null;
      };
      let yfrom = spec ? yearParam(searchParams?.yfrom) : null;
      let yto = spec ? yearParam(searchParams?.yto) : null;
      if (yfrom && yto && yfrom > yto) [yfrom, yto] = [yto, yfrom];
      const yearRange = spec && (yfrom || yto) ? { from: yfrom ?? 1900, to: yto ?? 2100 } : null;
      // Distance (50 par défaut) et bassin (25 par défaut).
      const distRaw = Array.isArray(searchParams?.dist) ? searchParams.dist[0] : searchParams?.dist;
      const distParsed = parseInt(distRaw, 10);
      const dist = distRaw === "all" ? "all" : Number.isInteger(distParsed) && distParsed > 0 ? distParsed : 50;
      const poolFilter = searchParams?.pool === "50" ? 50 : 25;
      const compParam = typeof searchParams?.comp === "string" ? searchParams.comp : "";
      const competitionId = /^[0-9a-f-]{36}$/i.test(compParam) ? compParam : null;
      const { sections, competitions, clubLabel, availableYears, availableDistances, excludedClubs, error } = await buildMpaData(supabase, {
        cats: spec ? null : selectedCats,
        yearRange,
        dist,
        pool: poolFilter,
        clubOnly,
        rhoneOnly,
        competitionId,
        swimmerId: selectedSwimmerId,
      });
      mpaFilter = (
        <MpaFilters
          swimmerId={selectedSwimmerId}
          state={{ cats: selectedCats, spec, yfrom, yto, dist, pool: poolFilter, club: clubOnly, rhone: rhoneOnly, comp: competitionId }}
          competitions={competitions}
          clubLabel={clubLabel}
          availableYears={availableYears}
          availableDistances={availableDistances}
          excludedClubs={excludedClubs}
        />
      );
      performancesContent = <MpaTab sections={sections} error={error} />;
    } else if (selectedSwimmerId) {
      const { data: resultRows } = await supabase
        .from("swim_results")
        .select("*, swim_competitions(name, city, competition_date, pool_length)")
        .eq("swimmer_id", selectedSwimmerId)
        .order("competition_date", { referencedTable: "swim_competitions", ascending: true });
      results = resultRows ?? [];

      const best = {};
      for (const r of results) {
        const key = `${r.distance_m}-${r.stroke}-${r.swim_competitions?.pool_length ?? r.pool_length}`;
        if (r.time_ms == null) continue;
        const current = best[key];
        if (!current || r.time_ms < current.time_ms) {
          best[key] = r;
        } else if (r.time_ms === current.time_ms && current.points == null && r.points != null) {
          // Deux lignes à temps identique (ex. doublon issu d'anciennes
          // synchros) : on garde celle qui a des points renseignés.
          best[key] = r;
        }
      }
      mppRows = Object.values(best).sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0));

      if (view === "graph") {
        const { radarData, trendSeries } = await buildGraphData(supabase, mppRows, results);
        performancesContent = (
          <GraphiqueTab swimmerLabel={swimmerOptions.find((o) => o.id === selectedSwimmerId)?.label} radarData={radarData} trendSeries={trendSeries} />
        );
      } else if (view === "relay") {
        // Construite depuis swim_relay_legs (et non swim_results) : c'est la
        // seule table qui garde TOUTES les positions nagées par la nageuse
        // dans un relais. swim_results ne contient que le 1er relayeur
        // (seule position assimilable à une épreuve individuelle côté FFN),
        // donc filtrer swim_results par relay_ffn_result_id faisait
        // disparaître les relais nagés en 2e/3e/4e position.
        const { data: legRows } = await supabase
          .from("swim_relay_legs")
          .select("*, swim_relay_teams(*, swim_competitions(name, city, competition_date, pool_length))")
          .eq("swimmer_id", selectedSwimmerId);

        const relayLegs = (legRows ?? []).filter((l) => l.swim_relay_teams);

        // Classement complet de chaque épreuve de relais rencontrée (une
        // requête par épreuve/genre/compétition distincte, pas par relais
        // individuel), pour alimenter le détail dépliable de chaque ligne.
        const relayFieldByTeamId = {};
        const seenEventKeys = new Set();
        const uniqueEvents = [];
        for (const leg of relayLegs) {
          const team = leg.swim_relay_teams;
          const eventKey = `${team.competition_id}-${team.event_name}-${team.gender}`;
          if (seenEventKeys.has(eventKey)) continue;
          seenEventKeys.add(eventKey);
          uniqueEvents.push(team);
        }

        await Promise.all(
          uniqueEvents.map(async (team) => {
            const { data: allTeams } = await supabase
              .from("swim_relay_teams")
              .select(
                "*, swim_relay_legs(position, swimmer_id, leg_time_ms, cumulative_time_ms, swimmers(full_name, club, gender))"
              )
              .eq("competition_id", team.competition_id)
              .eq("event_name", team.event_name)
              .eq("gender", team.gender)
              .order("team_time_ms", { ascending: true })
              .limit(100);

            if (allTeams && allTeams.length > 0) {
              // Toutes les équipes de cette épreuve partagent la même entrée —
              // on la retrouve par team.id pour chacune d'entre elles.
              for (const t of allTeams) {
                relayFieldByTeamId[t.id] = { teams: allTeams, eventName: team.event_name };
              }
            }
          })
        );

        performancesContent = (
          <RelayTab swimmerId={selectedSwimmerId} relayLegs={relayLegs} relayFieldByTeamId={relayFieldByTeamId} />
        );
      } else {
        // Pour chaque ligne réellement affichée (pas toutes ses performances,
        // juste celles de la vue courante), on va chercher le classement
        // complet — soit individuel (une compétition + une épreuve + un genre
        // = ~150 lignes max), soit, pour les performances issues d'un 1er
        // relayeur, le classement complet des ÉQUIPES de la course de relais.
        // Requêtes ciblées plutôt qu'une grosse requête globale qui dépassait
        // la limite de 1000 lignes de Supabase et tronquait silencieusement
        // les résultats.
        const rowsToExpand = view === "mpp" ? mppRows : results;
        const seenKeys = new Set();
        const uniqueRows = [];
        for (const r of rowsToExpand) {
          const key = `${r.competition_id}-${r.event_name}-${r.gender}-${r.relay_ffn_result_id ?? "solo"}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          uniqueRows.push({ key, r });
        }

        await Promise.all(
          uniqueRows.map(async ({ key, r }) => {
            if (r.relay_ffn_result_id) {
              const { data: thisTeam } = await supabase
                .from("swim_relay_teams")
                .select("*")
                .eq("competition_id", r.competition_id)
                .eq("ffn_result_id", r.relay_ffn_result_id)
                .maybeSingle();

              if (!thisTeam) return;

              const { data: allTeams } = await supabase
                .from("swim_relay_teams")
                .select(
                  "*, swim_relay_legs(position, swimmer_id, leg_time_ms, cumulative_time_ms, swimmers(full_name, club, gender))"
                )
                .eq("competition_id", r.competition_id)
                .eq("event_name", thisTeam.event_name)
                .eq("gender", thisTeam.gender)
                .order("team_time_ms", { ascending: true })
                .limit(100);

              if (allTeams && allTeams.length > 0) {
                relayFieldByKey[key] = { teams: allTeams, eventName: thisTeam.event_name };
              }
              return;
            }

            const { data: meetRows } = await supabase
              .from("swim_results")
              .select("*, swimmers(full_name, club, is_flagged)")
              .eq("competition_id", r.competition_id)
              .eq("event_name", r.event_name)
              .eq("gender", r.gender)
              .limit(300);

            if (meetRows && meetRows.length > 1) {
              meetRowsByKey[key] = meetRows;
            }
          })
        );

        performancesContent = (
          <PerformancesTab
            swimmerId={selectedSwimmerId}
            results={results}
            mppRows={mppRows}
            view={view}
            meetRowsByKey={meetRowsByKey}
            relayFieldByKey={relayFieldByKey}
          />
        );
      }
    }
  } else if (tab === "suivi") {
    const { data: followedSwimmers } = await supabase
      .from("swimmers")
      .select("*")
      .eq("is_flagged", true)
      .order("full_name");

    const followed = followedSwimmers ?? [];

    const catParam = searchParams?.cat;
    const catFilterActive = catParam !== undefined;
    const selectedCategories = !catFilterActive
      ? SWIM_CATEGORIES.map((c) => c.key)
      : Array.isArray(catParam)
        ? catParam
        : [catParam];

    // Une nageuse sans année de naissance connue reste toujours visible
    // (catégorie inconnue), même filtre appliqué à toutes les autres
    // sélections de nageuses suivies dans cet onglet.
    const followedInCategory = followed.filter((s) => {
      const cat = swimCategoryFromBirthYear(s.birth_year);
      return cat === null || selectedCategories.includes(cat);
    });

    const competitionId = searchParams?.competition || null;
    let competitionInfo = null;
    if (competitionId) {
      const { data } = await supabase
        .from("swim_competitions")
        .select("id, name, city, competition_date")
        .eq("id", competitionId)
        .maybeSingle();
      competitionInfo = data;
    }

    if (followed.length === 0) {
      suiviContent = (
        <div className="rounded-card bg-white p-6 text-center text-sm text-ink/50 shadow-sm">
          Aucune nageuse suivie pour l'instant — va dans l'onglet Participants pour en suivre une.
        </div>
      );
    } else if (followedInCategory.length === 0) {
      suiviContent = (
        <SuiviTab
          nageOptions={[]}
          selectedNage={null}
          scatterPoints={[]}
          trendSeries={[]}
          selectedCategories={selectedCategories}
          competitionInfo={competitionInfo}
          emptyMessage="Aucune nageuse suivie ne correspond aux catégories sélectionnées."
        />
      );
    } else {
      // Venant du clic sur l'icône graphique d'une performance : on ne
      // propose que les nages effectivement nagées par une nageuse suivie
      // À CETTE compétition précise (pas tout l'historique) — mais une fois
      // une nage choisie, le graphique lui-même reste basé sur tout
      // l'historique, comme d'habitude. Ça évite de perdre la comparaison
      // avec les saisons précédentes juste parce qu'on est parti d'une
      // compétition donnée.
      let resultsQuery = supabase
        .from("swim_results")
        .select("event_name, gender, pool_length, distance_m, stroke")
        .in(
          "swimmer_id",
          followedInCategory.map((s) => s.id)
        )
        .eq("gender", "F")
        .not("event_name", "is", null);
      if (competitionId) {
        resultsQuery = resultsQuery.eq("competition_id", competitionId);
      }
      const { data: followedResults } = await resultsQuery;

      const nageOptions = buildNageOptions(followedResults);
      const selectedNageKey = searchParams?.nage || nageOptions[0]?.key || null;
      const selectedNage = nageOptions.find((o) => o.key === selectedNageKey) ?? nageOptions[0] ?? null;

      if (selectedNage) {
        const { scatterPoints, avgTime, rank1Time, rank3Time, trendSeries } = await buildSuiviData(
          supabase,
          selectedNage,
          followedInCategory,
          selectedCategories,
          competitionId
        );
        suiviContent = (
          <SuiviTab
            nageOptions={nageOptions}
            selectedNage={selectedNage}
            scatterPoints={scatterPoints}
            avgTime={avgTime}
            rank1Time={rank1Time}
            rank3Time={rank3Time}
            trendSeries={trendSeries}
            selectedCategories={selectedCategories}
            competitionInfo={competitionInfo}
            competitionId={competitionId}
          />
        );
      } else {
        suiviContent = (
          <SuiviTab
            nageOptions={[]}
            selectedNage={null}
            scatterPoints={[]}
            trendSeries={[]}
            selectedCategories={selectedCategories}
            competitionInfo={competitionInfo}
            competitionId={competitionId}
          />
        );
      }
    }
  } else {
    const q = (searchParams?.q ?? "").trim();
    const hasQuery = q.length > 0;

    let searchResults = [];
    if (hasQuery) {
      const { data } = await supabase
        .from("swimmers")
        .select("*")
        .or(`full_name.ilike.%${q}%,club.ilike.%${q}%`)
        .order("full_name")
        .limit(30);
      searchResults = data ?? [];
    }

    const { data: followedData } = await supabase
      .from("swimmers")
      .select("*")
      .eq("is_flagged", true)
      .order("full_name");

    participantsContent = (
      <ParticipantsTab
        searchResults={searchResults}
        followed={followedData ?? []}
        hasQuery={hasQuery}
        query={q}
      />
    );
  }

  const { data: allPlannedCompetitions } = assignments && assignments.length > 0
    ? await supabase
        .from("swim_planned_competitions")
        .select("*")
        .in(
          "participant_sport_id",
          assignments.map((a) => a.id)
        )
        .order("start_date")
    : { data: [] };
  const plannedByPs = {};
  (allPlannedCompetitions ?? []).forEach((row) => {
    if (!plannedByPs[row.participant_sport_id]) plannedByPs[row.participant_sport_id] = [];
    plannedByPs[row.participant_sport_id].push(row);
  });

  // Compétitions passées de chaque nageuse suivie (toutes celles où elle a un
  // résultat individuel OU a nagé un relais), rattachées via ffn_swimmer_id.
  const COMP_COLS = "id, ffn_competition_id, name, city, level, pool_length, competition_date, season_year";
  const ffnIds = (assignments ?? []).map((a) => a.ffn_swimmer_id).filter(Boolean);
  const pastByPs = {};
  if (ffnIds.length > 0) {
    const { data: swimmerRows } = await supabase.from("swimmers").select("id, ffn_swimmer_id").in("ffn_swimmer_id", ffnIds);
    const swimmerUuids = (swimmerRows ?? []).map((w) => w.id);
    if (swimmerUuids.length > 0) {
      const [resRes, legRes] = await Promise.all([
        fetchAllRows(
          supabase,
          "swim_results",
          `swimmer_id, swim_competitions(${COMP_COLS})`,
          (q) => q.in("swimmer_id", swimmerUuids)
        ),
        fetchAllRows(
          supabase,
          "swim_relay_legs",
          `swimmer_id, swim_relay_teams(swim_competitions(${COMP_COLS}))`,
          (q) => q.in("swimmer_id", swimmerUuids),
          ["relay_team_id", "position"]
        ),
      ]);
      const compsBySwimmer = new Map(); // swimmer uuid -> Map(competition id -> competition)
      const add = (swimmerId, comp) => {
        if (!comp) return;
        if (!compsBySwimmer.has(swimmerId)) compsBySwimmer.set(swimmerId, new Map());
        compsBySwimmer.get(swimmerId).set(comp.id, comp);
      };
      resRes.rows.forEach((r) => add(r.swimmer_id, r.swim_competitions));
      legRes.rows.forEach((l) => add(l.swimmer_id, l.swim_relay_teams?.swim_competitions));
      const uuidByFfn = new Map((swimmerRows ?? []).map((w) => [w.ffn_swimmer_id, w.id]));
      (assignments ?? []).forEach((ps) => {
        const comps = compsBySwimmer.get(uuidByFfn.get(ps.ffn_swimmer_id));
        pastByPs[ps.id] = comps ? [...comps.values()] : [];
      });
    }
  }

  // Filtre d'année du calendrier prévisionnel (?planyear=2025 ou "all"),
  // en conservant les autres paramètres de la page dans l'URL du select.
  const planYear = typeof searchParams?.planyear === "string" ? searchParams.planyear : null;
  const keptParams = new URLSearchParams();
  Object.entries(searchParams ?? {}).forEach(([k, v]) => {
    if (k === "planyear") return;
    (Array.isArray(v) ? v : [v]).forEach((x) => keptParams.append(k, x));
  });
  const yearBasePath = keptParams.toString() ? `/natation?${keptParams.toString()}&` : "/natation?";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl uppercase tracking-tight text-navy">
          Natation
        </h1>
        <p className="mt-1 text-ink/60">
          Compétitions départementales du club, synchronisées depuis la FFN.
        </p>
      </div>

      <p className="rounded-card bg-lagoon-light p-3 text-xs text-navy">
        La synchro utilise des pages publiques de la FFN, pas une API officielle — si
        ça échoue, le message sous le bouton Synchroniser t'indique quoi faire.
      </p>

      <div className="space-y-3">
        {(assignments ?? []).map((ps) => (
          <div key={ps.id} className="space-y-3">
            <SyncCard ps={ps} />
            <PlannedCompetitionsCard
              ps={ps}
              plannedCompetitions={plannedByPs[ps.id] ?? []}
              pastCompetitions={pastByPs[ps.id] ?? []}
              planYear={planYear}
              yearBasePath={yearBasePath}
            />
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <Link
          href="/natation?tab=performances"
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
            tab === "performances" ? "bg-navy text-white" : "bg-white text-ink/60"
          }`}
        >
          Performances
        </Link>
        <Link
          href="/natation?tab=participants"
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
            tab === "participants" ? "bg-navy text-white" : "bg-white text-ink/60"
          }`}
        >
          Participants
        </Link>
        <Link
          href="/natation?tab=suivi"
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
            tab === "suivi" ? "bg-navy text-white" : "bg-white text-ink/60"
          }`}
        >
          Suivi
        </Link>
      </div>

      {tab === "performances" && (
        <>
          {view !== "mpa" && swimmerOptions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {swimmerOptions.map((opt) => (
                <Link
                  key={opt.id}
                  href={`/natation?tab=performances&view=${view}&swimmer=${opt.id}`}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    opt.id === selectedSwimmerId
                      ? "bg-cardinal text-white"
                      : "bg-white text-ink/50 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </Link>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <Link
              href={`/natation?tab=performances&view=mpp&swimmer=${selectedSwimmerId ?? ""}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view === "mpp" ? "bg-lagoon text-white" : "bg-white text-ink/50"
              }`}
            >
              MPP
            </Link>
            <Link
              href={`/natation?tab=performances&view=all&swimmer=${selectedSwimmerId ?? ""}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view === "all" ? "bg-lagoon text-white" : "bg-white text-ink/50"
              }`}
            >
              Performances
            </Link>
            <Link
              href={`/natation?tab=performances&view=relay&swimmer=${selectedSwimmerId ?? ""}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view === "relay" ? "bg-lagoon text-white" : "bg-white text-ink/50"
              }`}
            >
              Relais
            </Link>
            <Link
              href={`/natation?tab=performances&view=mpa&swimmer=${selectedSwimmerId ?? ""}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view === "mpa" ? "bg-lagoon text-white" : "bg-white text-ink/50"
              }`}
            >
              MPA
            </Link>
            <Link
              href={`/natation?tab=performances&view=graph&swimmer=${selectedSwimmerId ?? ""}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view === "graph" ? "bg-lagoon text-white" : "bg-white text-ink/50"
              }`}
            >
              Graphique
            </Link>
          </div>
          {view === "mpa" && mpaFilter}
        </>
      )}

      {tab === "performances" ? performancesContent : tab === "suivi" ? suiviContent : participantsContent}
    </div>
  );
}

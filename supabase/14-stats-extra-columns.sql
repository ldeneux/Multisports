-- =============================================================================
-- 14 — Interceptions, balles perdues, contres, contres subis (comme TeamStats)
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor. Idempotent : relancer ne casse rien.
--
-- L'ÉVALUATION n'est pas stockée : elle est recalculée à l'affichage
--   = (points + rebonds + passes + interceptions + contres + fautes subies)
--   - (tirs et LF manqués + balles perdues + fautes commises + contres subis)
--
-- Les matchs DÉJÀ importés auront 0 dans ces colonnes tant qu'on ne les recharge pas :
-- ouvrir la feuille du match > « Charger depuis TeamStats » (remplace les stats du match).
-- =============================================================================

alter table multisports.basketball_match_stats
  add column if not exists steals integer not null default 0,         -- interceptions
  add column if not exists turnovers integer not null default 0,      -- balles perdues
  add column if not exists blocks integer not null default 0,         -- contres
  add column if not exists blocks_against integer not null default 0; -- contres subis

alter table multisports.basketball_match_period_stats
  add column if not exists steals integer not null default 0,
  add column if not exists turnovers integer not null default 0,
  add column if not exists blocks integer not null default 0,
  add column if not exists blocks_against integer not null default 0;

notify pgrst, 'reload schema';

import type { LeagueSettings, Position, ScoringFormat } from "./types";
import { LIVE_TEAM_COUNT } from "./league";

export const defaultLeagueSettings: LeagueSettings = {
  teamCount: LIVE_TEAM_COUNT,
  scoringFormat: "ppr",
  qb: 1,
  rb: 2,
  wr: 2,
  te: 1,
  flex: 1,
  superflex: 0,
  k: 1,
  dst: 1,
  bench: 7,
  passingTd: 4,
  interception: -2,
  reception: 1,
  positionMaximums: {
    QB: 4,
    RB: 8,
    WR: 8,
    TE: 3,
    K: 3,
    DST: 3
  }
};

export function scoringReceptionValue(format: ScoringFormat): number {
  if (format === "ppr") return 1;
  if (format === "half-ppr") return 0.5;
  return 0;
}

export function normalizeSettings(settings: Partial<LeagueSettings>): LeagueSettings {
  const merged = { ...defaultLeagueSettings, ...settings };

  return {
    ...merged,
    teamCount: LIVE_TEAM_COUNT,
    scoringFormat: "ppr",
    qb: clampWhole(merged.qb, 0, 4),
    rb: clampWhole(merged.rb, 0, 6),
    wr: clampWhole(merged.wr, 0, 6),
    te: clampWhole(merged.te, 0, 4),
    flex: clampWhole(merged.flex, 0, 4),
    superflex: clampWhole(merged.superflex, 0, 3),
    k: clampWhole(merged.k, 0, 3),
    dst: clampWhole(merged.dst, 0, 3),
    bench: clampWhole(merged.bench, 0, 15),
    passingTd: Number.isFinite(merged.passingTd) ? merged.passingTd : 4,
    interception: Number.isFinite(merged.interception) ? merged.interception : -2,
    reception: scoringReceptionValue("ppr"),
    positionMaximums: normalizePositionMaximums(merged.positionMaximums)
  };
}

export function getStarterSlots(settings: LeagueSettings): Record<Position, number> {
  return {
    QB: settings.qb + settings.superflex,
    RB: settings.rb,
    WR: settings.wr,
    TE: settings.te,
    K: settings.k,
    DST: settings.dst
  };
}

export function getRosterSize(settings: LeagueSettings): number {
  return (
    settings.qb +
    settings.rb +
    settings.wr +
    settings.te +
    settings.flex +
    settings.superflex +
    settings.k +
    settings.dst +
    settings.bench
  );
}

export function getDraftRounds(settings: LeagueSettings): number {
  return Math.max(1, getRosterSize(settings));
}

export function getTotalDraftPicks(settings: LeagueSettings): number {
  return settings.teamCount * getDraftRounds(settings);
}

export function getPositionMaximums(settings: LeagueSettings): Record<Position, number> {
  return normalizePositionMaximums(settings.positionMaximums);
}

function clampWhole(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizePositionMaximums(maximums?: Partial<Record<Position, number>>): Record<Position, number> {
  return {
    QB: clampWhole(maximums?.QB ?? defaultLeagueSettings.positionMaximums.QB, 1, 8),
    RB: clampWhole(maximums?.RB ?? defaultLeagueSettings.positionMaximums.RB, 1, 12),
    WR: clampWhole(maximums?.WR ?? defaultLeagueSettings.positionMaximums.WR, 1, 12),
    TE: clampWhole(maximums?.TE ?? defaultLeagueSettings.positionMaximums.TE, 1, 8),
    K: clampWhole(maximums?.K ?? defaultLeagueSettings.positionMaximums.K, 0, 6),
    DST: clampWhole(maximums?.DST ?? defaultLeagueSettings.positionMaximums.DST, 0, 6)
  };
}

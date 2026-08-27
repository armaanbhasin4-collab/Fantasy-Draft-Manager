import { buildRosters, getAvailablePlayers, getTeamsPickingBeforeNextUserPick } from "./draft";
import { getPositionMaximums, getStarterSlots } from "./settings";
import { FLEX_POSITIONS, POSITIONS, type DraftState, type Player, type PlayerTrend, type Position } from "./types";

export interface PositionScarcityReport {
  position: Position;
  totalRemaining: number;
  startableRemaining: number;
  currentTierRemaining: number;
  currentTierAvgPpg?: number;
  nextTierAvgPpg?: number;
  tierDrop: number;
  teamsWithNeed: number;
  teamsBeforeUserWithNeed: number;
  recentPicksAtPosition: number;
  scarcityScore: number;
  depthIndex: number;
  label: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface PlayerAnalytics {
  projectedPpg: number;
  estimated17GamePoints: number;
  estimated14WeekPoints: number;
  replacementPpg: number;
  vor: number;
  draftValue: number;
  trend: PlayerTrend;
  twoYearAvgPpg?: number;
  weightedRecentPpg?: number;
  projectionDelta?: number;
  projectionGrowthPct?: number;
  durabilityScore?: number;
  averageGames?: number;
  projectionConfidence: number;
  riskScore: number;
  upsideScore: number;
  consensusLabel: "3-SOURCE CONSENSUS" | "2-SOURCE CONSENSUS" | "SINGLE SOURCE";
}

const REPLACEMENT_RANGES: Record<Position, [number, number]> = {
  QB: [15, 18],
  RB: [35, 42],
  WR: [42, 49],
  TE: [15, 18],
  K: [15, 18],
  DST: [15, 18]
};

export function getProjectedPpg(player: Player): number {
  return player.pfnProjectedPpg ?? (player.projectedPoints ? player.projectedPoints / 17 : 0);
}

export function getConsensusRank(player: Player): number | undefined {
  return player.consensusRank ?? player.ecr ?? player.adp;
}

export function getConsensusTier(player: Player): number | undefined {
  return player.consensusTier ?? player.tier;
}

export function calculateReplacementPpg(players: Player[], state: DraftState, position: Position): number {
  const available = getAvailablePlayers(players, state)
    .filter((player) => player.position === position)
    .sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a));
  const [low, high] = REPLACEMENT_RANGES[position];
  const startIndex = Math.max(0, Math.min(available.length - 1, low - 1));
  const endIndex = Math.max(startIndex + 1, Math.min(available.length, high));
  const slice = available.slice(startIndex, endIndex);
  if (slice.length === 0) return available.at(-1) ? getProjectedPpg(available[available.length - 1]) : 0;
  return average(slice.map(getProjectedPpg));
}

export function calculateReplacementPpgByPosition(players: Player[], state: DraftState): Record<Position, number> {
  return POSITIONS.reduce<Record<Position, number>>((acc, position) => {
    acc[position] = calculateReplacementPpg(players, state, position);
    return acc;
  }, {} as Record<Position, number>);
}

export function calculateVor(player: Player, players: Player[], state: DraftState): number {
  return getProjectedPpg(player) - calculateReplacementPpg(players, state, player.position);
}

export function calculateDraftValue(player: Player, currentPick: number): number {
  const rank = getConsensusRank(player);
  if (!rank) return 0;
  return Math.round((rank - currentPick) * 10) / 10;
}

export function getNeedLevel(players: Player[], state: DraftState, teamSlot: number, position: Position) {
  const roster = buildRosters(players, state).find((entry) => entry.teamSlot === teamSlot);
  if (!roster) return "NONE" as const;
  const starters = getStarterSlots(state.settings);
  const maximums = getPositionMaximums(state.settings);
  const count = roster.counts[position] ?? 0;
  const starterVacancy = Math.max(0, starters[position] - count);
  const maxRemaining = Math.max(0, maximums[position] - count);

  if (maxRemaining === 0) return "NONE" as const;
  if (starterVacancy > 0) return "CRITICAL" as const;
  if (FLEX_POSITIONS.includes(position)) {
    const flexDepth = FLEX_POSITIONS.reduce((total, pos) => {
      const baseline = getStarterSlots(state.settings)[pos];
      return total + Math.max(0, (roster.counts[pos] ?? 0) - baseline);
    }, 0);
    if (flexDepth < state.settings.flex) return "STRONG" as const;
    if (count < starters[position] + 2) return "MODERATE" as const;
  }
  if ((position === "QB" || position === "TE") && count < starters[position] + 1) return "MODERATE" as const;
  if ((position === "K" || position === "DST") && count < starters[position]) return "STRONG" as const;
  return count < maximums[position] ? "LOW" as const : "NONE" as const;
}

export function calculatePositionScarcity(players: Player[], state: DraftState, position: Position): PositionScarcityReport {
  const available = getAvailablePlayers(players, state);
  const samePosition = available
    .filter((player) => player.position === position)
    .sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a));
  const currentTier = samePosition[0] ? getConsensusTier(samePosition[0]) ?? 99 : 99;
  const currentTierPlayers = samePosition.filter((player) => (getConsensusTier(player) ?? 99) === currentTier);
  const nextTierPlayers = samePosition.filter((player) => (getConsensusTier(player) ?? 99) === currentTier + 1);
  const starters = getStarterSlots(state.settings);
  const replacement = calculateReplacementPpg(players, state, position);
  const startableRemaining = samePosition.filter((player) => getProjectedPpg(player) >= replacement).length;
  const currentTierAvgPpg = currentTierPlayers.length ? average(currentTierPlayers.map(getProjectedPpg)) : undefined;
  const nextTierAvgPpg = nextTierPlayers.length ? average(nextTierPlayers.map(getProjectedPpg)) : undefined;
  const tierDrop = Math.max(0, (currentTierAvgPpg ?? 0) - (nextTierAvgPpg ?? replacement));
  const rosters = buildRosters(players, state);
  const teamsWithNeed = rosters.filter((roster) => getNeedLevel(players, state, roster.teamSlot, position) !== "NONE").length;
  const teamsBeforeUser = new Set(getTeamsPickingBeforeNextUserPick(state));
  const teamsBeforeUserWithNeed = rosters.filter(
    (roster) => teamsBeforeUser.has(roster.teamSlot) && ["CRITICAL", "STRONG", "MODERATE"].includes(getNeedLevel(players, state, roster.teamSlot, position))
  ).length;
  const recentWindow = Math.min(12, state.picks.length);
  const playerById = new Map(players.map((player) => [player.id, player]));
  const recentPicksAtPosition = state.picks
    .slice(-recentWindow)
    .filter((pick) => playerById.get(pick.playerId)?.position === position).length;
  const leagueDemand = teamsWithNeed / Math.max(1, state.settings.teamCount);
  const beforeDemand = teamsBeforeUserWithNeed / Math.max(1, teamsBeforeUser.size);
  const rosterUrgency = state.userSlot
    ? ["CRITICAL", "STRONG"].includes(getNeedLevel(players, state, state.userSlot, position))
      ? 1
      : getNeedLevel(players, state, state.userSlot, position) === "MODERATE"
        ? 0.55
        : 0.15
    : 0.45;
  const tierScarcity = currentTierPlayers.length <= 1 ? 1 : currentTierPlayers.length <= 3 ? 0.72 : currentTierPlayers.length <= 6 ? 0.42 : 0.18;
  const ppgDrop = Math.min(1, tierDrop / 3.5);
  const vorDrop = Math.min(1, Math.max(0, getProjectedPpg(samePosition[0] ?? fallbackZero(position)) - replacement) / 5);
  const recentVelocity = recentWindow ? recentPicksAtPosition / recentWindow : 0;

  const scarcityScore = Math.round(
    (tierScarcity * 0.22 +
      ppgDrop * 0.18 +
      leagueDemand * 0.18 +
      vorDrop * 0.14 +
      beforeDemand * 0.1 +
      recentVelocity * 0.09 +
      rosterUrgency * 0.09) *
      100
  );
  const depthIndex = Math.round(
    Math.max(0, Math.min(1, startableRemaining / Math.max(1, state.settings.teamCount * Math.max(1, starters[position])))) * 100
  );

  return {
    position,
    totalRemaining: samePosition.length,
    startableRemaining,
    currentTierRemaining: currentTierPlayers.length,
    currentTierAvgPpg,
    nextTierAvgPpg,
    tierDrop,
    teamsWithNeed,
    teamsBeforeUserWithNeed,
    recentPicksAtPosition,
    scarcityScore,
    depthIndex,
    label: scarcityLabel(scarcityScore)
  };
}

export function calculatePlayerAnalytics(player: Player, players: Player[], state: DraftState): PlayerAnalytics {
  const projectedPpg = getProjectedPpg(player);
  const replacementPpg = calculateReplacementPpg(players, state, player.position);
  const vor = projectedPpg - replacementPpg;
  const ppg2024 = player.historical2024?.fantasyPointsPerGame;
  const ppg2025 = player.historical?.fantasyPointsPerGame;
  const twoYearAvgPpg = ppg2024 !== undefined && ppg2025 !== undefined ? average([ppg2024, ppg2025]) : undefined;
  const weightedRecentPpg = player.weightedRecentPpg ?? (ppg2024 !== undefined && ppg2025 !== undefined ? ppg2025 * 0.65 + ppg2024 * 0.35 : twoYearAvgPpg);
  const projectionDelta = weightedRecentPpg !== undefined ? projectedPpg - weightedRecentPpg : undefined;
  const projectionGrowthPct = weightedRecentPpg && weightedRecentPpg > 0 ? projectionDelta! / weightedRecentPpg : undefined;
  const games = [player.historical2024?.games, player.historical?.games].filter((value): value is number => value !== undefined);
  const averageGames = games.length ? average(games) : undefined;
  const durabilityScore = averageGames !== undefined ? Math.round(Math.min(1, averageGames / 17) * 100) : undefined;
  const sourceCount = player.sourceCountConsensus ?? ([player.pfnRank, player.fantasyProsRank, player.sportingNewsRank].filter(Boolean).length || 1);
  const consensusConfidence = player.consensusConfidence ?? (sourceCount >= 3 ? 82 : sourceCount === 2 ? 68 : 48);
  const historyCoverage = player.historyCoverage ?? (games.length / 2) * 100;
  const riskFromConsensus = Math.min(40, (player.consensusRankStddev ?? player.consensusRankRange ?? 18) * 1.5);
  const riskFromHistory = durabilityScore === undefined ? 0 : Math.max(0, 100 - durabilityScore) * 0.25;
  const riskScore = Math.round(Math.max(0, Math.min(100, 30 + riskFromConsensus + riskFromHistory - consensusConfidence * 0.2)));
  const upsideScore = Math.round(Math.max(0, Math.min(100, 45 + Math.max(0, vor) * 8 + Math.max(0, projectionGrowthPct ?? 0) * 80)));

  return {
    projectedPpg,
    estimated17GamePoints: projectedPpg * 17,
    estimated14WeekPoints: projectedPpg * 14,
    replacementPpg,
    vor,
    draftValue: calculateDraftValue(player, state.picks.length + 1),
    trend: calculateTrend(projectionGrowthPct, ppg2024, ppg2025),
    twoYearAvgPpg,
    weightedRecentPpg,
    projectionDelta,
    projectionGrowthPct,
    durabilityScore,
    averageGames,
    projectionConfidence: Math.round(Math.max(0, Math.min(100, consensusConfidence * 0.75 + historyCoverage * 0.25))),
    riskScore,
    upsideScore,
    consensusLabel: sourceCount >= 3 ? "3-SOURCE CONSENSUS" : sourceCount === 2 ? "2-SOURCE CONSENSUS" : "SINGLE SOURCE"
  };
}

export function scarcityLabel(score: number): PositionScarcityReport["label"] {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}

export function formatNullable(value?: number, digits = 1): string {
  if (value === undefined || Number.isNaN(value)) return "N/A";
  return value.toFixed(digits);
}

function calculateTrend(growthPct: number | undefined, ppg2024?: number, ppg2025?: number): PlayerTrend {
  if (growthPct === undefined || (ppg2024 === undefined && ppg2025 === undefined)) return "INSUFFICIENT HISTORY";
  if (growthPct >= 0.22) return "STRONG RISE";
  if (growthPct >= 0.08) return "RISING";
  if (growthPct <= -0.22) return "STRONG DECLINE";
  if (growthPct <= -0.08) return "DECLINING";
  return "STABLE";
}

function average(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / Math.max(1, values.length);
}

function fallbackZero(position: Position): Player {
  return {
    id: `zero-${position}`,
    name: "Replacement",
    team: "N/A",
    position,
    projectedPoints: 0
  };
}

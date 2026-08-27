import {
  calculatePlayerAnalytics,
  calculatePositionScarcity,
  calculateReplacementPpgByPosition,
  getConsensusRank,
  getProjectedPpg,
  scarcityLabel
} from "./analytics";
import {
  buildRosters,
  getAvailablePlayers,
  getCurrentOverallPick,
  getNextUserPick,
  getOpponentDemandForPosition,
  getPositionRunSignals
} from "./draft";
import { getStarterSlots } from "./settings";
import { FLEX_POSITIONS, type DraftState, type Player, type Position, type Recommendation, type ScoreBreakdown } from "./types";

export interface RecommendationOptions {
  filter?: "OVERALL" | "ALL" | Position | "FLEX";
  limit?: number;
}

export function calculateReplacementLevels(players: Player[], state: DraftState): Record<Position, number> {
  return calculateReplacementPpgByPosition(players, state);
}

export function calculateRecommendations(players: Player[], state: DraftState, options: RecommendationOptions = {}): Recommendation[] {
  const available = getAvailablePlayers(players, state).filter((player) => {
    if (!options.filter || options.filter === "OVERALL" || options.filter === "ALL") return true;
    if (options.filter === "FLEX") return FLEX_POSITIONS.includes(player.position);
    return player.position === options.filter;
  });

  if (available.length === 0) return [];

  const replacementLevels = calculateReplacementLevels(players, state);
  const projections = available.map((player) => getProjectedPpg(player));
  const vors = available.map((player) => getProjectedPpg(player) - replacementLevels[player.position]);
  const minProjection = Math.min(...projections);
  const maxProjection = Math.max(...projections);
  const minVor = Math.min(...vors);
  const maxVor = Math.max(...vors);
  const currentPick = getCurrentOverallPick(state);
  const nextPick = getNextUserPick(state);
  const runSignals = getPositionRunSignals(players, state);

  return available
    .map((player) => {
      const projectedPpg = getProjectedPpg(player);
      const replacementPpg = replacementLevels[player.position];
      const vor = projectedPpg - replacementPpg;
      const chanceAvailableNextPick = estimateChanceAvailableAtNextPick(player, players, state);
      const scarcityReport = calculatePositionScarcity(players, state, player.position);
      const scarcity = scarcityReport.scarcityScore / 100;
      const rosterFit = calculateRosterFit(player, players, state);
      const opponentDemand = getOpponentDemandForPosition(players, state, player.position);
      const run = runSignals.find((signal) => signal.position === player.position);
      const runSignal = run ? (run.recommendation === "react" ? run.severity : -run.severity * 0.35) : 0;
      const adpSignal = calculateAdpValue(player, currentPick);
      const ecrSignal = normalizeInverse(getConsensusRank(player) ?? player.adp ?? 999, 1, 220);
      const analytics = calculatePlayerAnalytics(player, players, state);
      const costOfWaitingPpg = calculateCostOfWaitingPpg(player, available, state);

      const breakdown: ScoreBreakdown = {
        vor: normalize(vor, minVor, maxVor) * 24,
        projection: normalize(projectedPpg, minProjection, maxProjection) * 18,
        ecr: ecrSignal * 12,
        adpValue: adpSignal * 8,
        scarcity: scarcity * 14,
        rosterFit: rosterFit * 12,
        waitRisk: (1 - chanceAvailableNextPick) * 14,
        opponentDemand: opponentDemand * 6,
        runSignal: runSignal * 4
      };

      const rawScore = Object.values(breakdown).reduce((total, value) => total + value, 0);
      const fitScore = Math.max(0, Math.min(100, Math.round(rawScore)));
      const expectedAlternatives = getExpectedAlternatives(player, available, state, nextPick);

      return {
        player,
        draftScore: fitScore,
        fitScore,
        chanceAvailableNextPick,
        takenBeforeNextPick: 1 - chanceAvailableNextPick,
        expectedAlternatives,
        reasons: buildReasons(player, breakdown, chanceAvailableNextPick, expectedAlternatives, run?.label, vor, costOfWaitingPpg, opponentDemand),
        breakdown,
        projectedPpg,
        replacementPpg,
        vor,
        draftValue: analytics.draftValue,
        scarcityScore: scarcityReport.scarcityScore,
        scarcityLabel: scarcityLabel(scarcityReport.scarcityScore),
        depthIndex: scarcityReport.depthIndex,
        costOfWaitingPpg,
        riskScore: analytics.riskScore,
        upsideScore: analytics.upsideScore,
        projectionConfidence: analytics.projectionConfidence,
        trend: analytics.trend,
        durabilityScore: analytics.durabilityScore
      } satisfies Recommendation;
    })
    .sort((a, b) => b.draftScore - a.draftScore || (a.player.adp ?? 999) - (b.player.adp ?? 999))
    .slice(0, options.limit ?? 40);
}

export function buildTopRecommendationExplanation(recommendations: Recommendation[]): string {
  const top = recommendations[0];
  if (!top) return "No recommendations are available because the player board is empty.";

  const similar = recommendations.find(
    (candidate) => candidate.player.id !== top.player.id && candidate.player.position === top.player.position
  );
  const waitText =
    top.chanceAvailableNextPick <= 0.15
      ? `He has only a ${percent(top.chanceAvailableNextPick)} estimated chance to reach your next pick.`
      : top.chanceAvailableNextPick >= 0.55
        ? `He has a ${percent(top.chanceAvailableNextPick)} estimated chance to reach your next pick, so the recommendation is driven more by value than panic.`
        : `His ${percent(top.chanceAvailableNextPick)} estimated chance to reach your next pick makes waiting risky.`;

  const comparison = similar
    ? `${similar.player.name} is the nearest same-position fallback at a ${similar.draftScore} score with a ${percent(similar.chanceAvailableNextPick)} wait estimate.`
    : `There is no close same-position fallback in the current top recommendation set.`;

  return `TAKE NOW: ${top.player.name} has the strongest mix of value over replacement, roster fit, and scarcity on the current board. ${waitText} ${comparison}`;
}

export function estimateChanceAvailableAtNextPick(player: Player, players: Player[], state: DraftState): number {
  const nextPick = getNextUserPick(state);
  if (!nextPick) return 1;

  const currentPick = getCurrentOverallPick(state);
  const picksUntil = Math.max(1, nextPick - currentPick);
  const marketPick = player.espnAdp ?? player.adp ?? player.ecr ?? 999;
  const uncertainty = Math.max(7, marketPick * 0.16);
  const marketPressure = (nextPick - marketPick) / uncertainty;
  const opponentDemand = getOpponentDemandForPosition(players, state, player.position);
  const positionPressure = countSamePositionBefore(player, players, state, nextPick) / Math.max(1, picksUntil);
  const odds = 1 / (1 + Math.exp(marketPressure * 1.45 + opponentDemand * 1.1 + positionPressure * 0.35));
  return clamp(odds, 0.02, 0.98);
}

export function getAdjustedProjection(player: Player, state: DraftState): number {
  const stats = player.projectedStats;
  if (!stats) return player.projectedPoints;

  const receptionDelta = state.settings.reception - 1;
  const passingTdDelta = state.settings.passingTd - 4;
  const interceptionDelta = state.settings.interception - -2;

  return Math.max(
    0,
    player.projectedPoints +
      (stats.receptions ?? 0) * receptionDelta +
      (stats.passTds ?? 0) * passingTdDelta +
      (stats.interceptions ?? 0) * interceptionDelta
  );
}

function calculateCostOfWaitingPpg(player: Player, available: Player[], state: DraftState): number | undefined {
  const nextPick = getNextUserPick(state);
  if (!nextPick) return undefined;
  const alternatives = getExpectedAlternatives(player, available, state, nextPick).filter(
    (candidate) => candidate.position === player.position || (FLEX_POSITIONS.includes(player.position) && FLEX_POSITIONS.includes(candidate.position))
  );
  if (alternatives.length === 0) return undefined;
  return getProjectedPpg(player) - getProjectedPpg(alternatives[0]);
}

function calculateRosterFit(player: Player, players: Player[], state: DraftState): number {
  if (!state.userSlot) return 0.72;
  const rosters = buildRosters(players, state);
  const userRoster = rosters.find((roster) => roster.teamSlot === state.userSlot);
  if (!userRoster) return 0.72;

  const starters = getStarterSlots(state.settings);
  const count = userRoster.counts[player.position] ?? 0;
  const currentPick = getCurrentOverallPick(state);

  if ((player.position === "K" || player.position === "DST") && currentPick < state.settings.teamCount * 11) {
    return count < starters[player.position] ? 0.22 : 0.04;
  }

  if (count < starters[player.position]) return 1;
  if (FLEX_POSITIONS.includes(player.position)) {
    const flexUsed = FLEX_POSITIONS.reduce((total, position) => {
      const extra = Math.max(0, (userRoster.counts[position] ?? 0) - starters[position]);
      return total + extra;
    }, 0);
    if (flexUsed < state.settings.flex + state.settings.bench * 0.35) return 0.82;
  }
  if (player.position === "QB" && state.settings.superflex > 0 && count < starters.QB + 1) return 0.86;
  return currentPick < 75 ? 0.35 : 0.58;
}

function calculateAdpValue(player: Player, currentPick: number): number {
  const market = getConsensusRank(player) ?? player.espnAdp ?? player.adp ?? player.ecr;
  if (!market) return 0.45;
  const discount = currentPick - market;
  if (discount >= 18) return 1;
  if (discount >= 8) return 0.82;
  if (discount >= 0) return 0.62;
  if (discount >= -10) return 0.42;
  return 0.22;
}

function getExpectedAlternatives(
  player: Player,
  available: Player[],
  state: DraftState,
  nextPick?: number
): Player[] {
  if (!nextPick) return [];

  return available
    .filter((candidate) => candidate.id !== player.id)
    .filter((candidate) => candidate.position === player.position || (player.position !== "QB" && FLEX_POSITIONS.includes(candidate.position)))
    .sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a))
    .filter((candidate) => quickChanceAvailable(candidate, state, nextPick) >= 0.48)
    .slice(0, 3);
}

function quickChanceAvailable(player: Player, state: DraftState, nextPick: number): number {
  const currentPick = getCurrentOverallPick(state);
  const marketPick = player.espnAdp ?? player.adp ?? player.ecr ?? 999;
  const uncertainty = Math.max(7, marketPick * 0.18);
  const marketPressure = (nextPick - marketPick) / uncertainty;
  const currentPressure = Math.max(0, currentPick - marketPick) / uncertainty;
  return clamp(1 / (1 + Math.exp(marketPressure * 1.35 + currentPressure)), 0.02, 0.98);
}

function countSamePositionBefore(player: Player, players: Player[], state: DraftState, nextPick: number): number {
  const currentPick = getCurrentOverallPick(state);
  const available = getAvailablePlayers(players, state).filter((candidate) => candidate.position === player.position);
  return available.filter((candidate) => {
    const market = candidate.espnAdp ?? candidate.adp ?? candidate.ecr ?? 999;
    return market >= currentPick && market <= nextPick && getAdjustedProjection(candidate, state) >= getAdjustedProjection(player, state) * 0.82;
  }).length;
}

function buildReasons(
  player: Player,
  breakdown: ScoreBreakdown,
  chanceAvailableNextPick: number,
  expectedAlternatives: Player[],
  runLabel?: string,
  vor?: number,
  costOfWaitingPpg?: number,
  opponentDemand?: number
): string[] {
  const reasons: string[] = [];
  if (vor !== undefined && vor >= 4) reasons.push(`+${vor.toFixed(1)} PPG over replacement`);
  else if (breakdown.vor >= 12) reasons.push("Strong value over replacement");
  if (breakdown.scarcity >= 9) reasons.push("Meaningful tier or position drop after this player");
  if (chanceAvailableNextPick <= 0.18) reasons.push(`${percent(chanceAvailableNextPick)} estimated chance to survive to your next pick`);
  if (costOfWaitingPpg !== undefined && costOfWaitingPpg >= 2) reasons.push(`Expected cost of waiting: -${costOfWaitingPpg.toFixed(1)} PPG`);
  if (breakdown.rosterFit >= 10) reasons.push(`Strong ${player.position} roster fit`);
  if (opponentDemand !== undefined && opponentDemand > 0) reasons.push(`${Math.round(opponentDemand * 100)}% of teams before you need ${player.position}`);
  if (runLabel && breakdown.runSignal > 0) reasons.push(`${runLabel} is making the remaining tier thinner`);
  if (runLabel && breakdown.runSignal < 0) reasons.push(`${runLabel} may be creating value elsewhere`);
  if (expectedAlternatives.length > 0) reasons.push(`Possible wait targets: ${expectedAlternatives.map((candidate) => candidate.name).join(", ")}`);

  return reasons.slice(0, 5);
}

function normalize(value: number, min: number, max: number): number {
  if (max - min < 0.001) return 0.5;
  return clamp((value - min) / (max - min), 0, 1);
}

function normalizeInverse(value: number, min: number, max: number): number {
  return 1 - normalize(value, min, max);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

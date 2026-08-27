import { calculatePositionScarcity, calculateReplacementPpgByPosition, getConsensusRank, getConsensusTier, getProjectedPpg } from "./analytics";
import { getAvailablePlayers, getCurrentOverallPick, getNextUserPick, getPickMeta, getUserPicks } from "./draft";
import { getDraftRounds, getPositionMaximums, getStarterSlots, getTotalDraftPicks } from "./settings";
import {
  type DraftState,
  FLEX_POSITIONS,
  type ExpectedBestPositionOption,
  type Player,
  type PlayerSimulationForecast,
  type Position,
  POSITIONS,
  type PositionForecast,
  type SimulationResult,
  type TierSurvivalForecast
} from "./types";

export interface MonteCarloOptions {
  iterations?: number;
  seed?: number;
  futurePickCount?: number;
}

interface SimRoster {
  counts: Record<Position, number>;
  playerIds: string[];
}

export function runMonteCarloDraft(players: Player[], state: DraftState, options: MonteCarloOptions | number = {}): SimulationResult {
  const normalizedOptions = typeof options === "number" ? { iterations: options } : options;
  const iterations = normalizedOptions.iterations ?? 200;
  const seed = normalizedOptions.seed ?? Date.now() + state.picks.length * 1009 + (state.userSlot ?? 0) * 37;
  const random = mulberry32(seed || 7);
  const available = getAvailablePlayers(players, state);
  const currentPick = getCurrentOverallPick(state);
  const totalPicks = getTotalDraftPicks(state.settings);
  const rounds = getDraftRounds(state.settings);
  const futureUserPicks = state.userSlot
    ? getUserPicks(state.userSlot, rounds, state.settings.teamCount)
        .filter((pick) => pick >= currentPick)
        .slice(0, normalizedOptions.futurePickCount ?? 4)
    : [];
  const nextPick = getNextUserPick(state);
  const watchedPlayers = available.slice().sort((a, b) => (getConsensusRank(a) ?? 999) - (getConsensusRank(b) ?? 999));
  const replacement = calculateReplacementPpgByPosition(players, state);
  const scarcityByPosition = Object.fromEntries(POSITIONS.map((position) => [position, calculatePositionScarcity(players, state, position)])) as Record<
    Position,
    ReturnType<typeof calculatePositionScarcity>
  >;
  const forecastAccumulator = new Map<string, number[]>();
  const futureAvailabilityCounts = new Map<string, Map<number, number>>();
  const beforeNextCounts = Object.fromEntries(POSITIONS.map((position) => [position, [] as number[]])) as Record<Position, number[]>;
  const tierKeys = buildTierKeys(watchedPlayers);
  const tierSurvivalCounts = new Map<string, number>();
  const expectedBest = createExpectedBestAccumulator();

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const drafted = new Set(state.picks.map((pick) => pick.playerId));
    const rosters = buildSimRosters(players, state);
    const simulatedPickByPlayer = new Map<string, number>();
    const pickedBeforeNext = Object.fromEntries(POSITIONS.map((position) => [position, 0])) as Record<Position, number>;

    for (let overall = currentPick; overall <= totalPicks; overall += 1) {
      if (futureUserPicks.includes(overall)) {
        recordFuturePickAvailability(watchedPlayers, drafted, overall, futureAvailabilityCounts);
        if (overall === nextPick) {
          recordExpectedBestAtPick(watchedPlayers, drafted, replacement, expectedBest);
        }
        continue;
      }

      const { round, teamSlot } = getPickMeta(overall, state.settings.teamCount);
      const choice = chooseWeightedOpponentPick({
        available: watchedPlayers,
        drafted,
        teamSlot,
        round,
        overall,
        rosters,
        state,
        replacement,
        scarcityByPosition,
        random
      });

      if (!choice) continue;
      drafted.add(choice.id);
      simulatedPickByPlayer.set(choice.id, overall);
      rosters[teamSlot].playerIds.push(choice.id);
      rosters[teamSlot].counts[choice.position] += 1;
      if (nextPick && overall < nextPick) pickedBeforeNext[choice.position] += 1;
    }

    for (const player of watchedPlayers) {
      const pick = simulatedPickByPlayer.get(player.id);
      if (pick !== undefined) {
        const picks = forecastAccumulator.get(player.id) ?? [];
        picks.push(pick);
        forecastAccumulator.set(player.id, picks);
      }
    }

    if (nextPick) {
      for (const position of POSITIONS) beforeNextCounts[position].push(pickedBeforeNext[position]);
      for (const key of tierKeys) {
        const [position, tierValue] = key.split(":") as [Position, string];
        const tier = Number(tierValue);
        const survives = watchedPlayers.some(
          (player) => player.position === position && (getConsensusTier(player) ?? 99) === tier && !drafted.has(player.id)
        );
        if (survives) tierSurvivalCounts.set(key, (tierSurvivalCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const playerForecasts: Record<string, PlayerSimulationForecast> = {};
  for (const player of watchedPlayers) {
    const picks = (forecastAccumulator.get(player.id) ?? []).sort((a, b) => a - b);
    const futureAvailability = futureAvailabilityCounts.get(player.id);
    const availableNextPick = nextPick ? (futureAvailability?.get(nextPick) ?? 0) / iterations : 1;
    const forecast: PlayerSimulationForecast = {
      playerId: player.id,
      averagePick: picks.length ? round(average(picks)) : undefined,
      medianPick: picks.length ? percentile(picks, 0.5) : undefined,
      percentile25Pick: picks.length ? percentile(picks, 0.25) : undefined,
      percentile75Pick: picks.length ? percentile(picks, 0.75) : undefined,
      earliestPick: picks[0],
      latestPick: picks.at(-1),
      mostCommonRound: mostCommonRound(picks, state.settings.teamCount),
      takenBeforeNextPick: round(nextPick ? 1 - availableNextPick : 0),
      availableNextPick: round(availableNextPick),
      availabilityByFuturePick: Object.fromEntries(
        futureUserPicks.map((pick) => [pick, round((futureAvailability?.get(pick) ?? 0) / iterations)])
      )
    };
    playerForecasts[player.id] = forecast;
  }

  const positionForecasts = Object.fromEntries(
    POSITIONS.map((position) => {
      const samples = beforeNextCounts[position];
      return [
        position,
        {
          expectedBeforeNextPick: round(samples.length ? average(samples) : 0),
          probabilityThreePlusBeforeNextPick: round(samples.length ? samples.filter((count) => count >= 3).length / samples.length : 0)
        } satisfies PositionForecast
      ];
    })
  ) as Record<Position, PositionForecast>;

  const tierSurvival: TierSurvivalForecast[] = tierKeys.map((key) => {
    const [position, tierValue] = key.split(":") as [Position, string];
    const tier = Number(tierValue);
    const survival = (tierSurvivalCounts.get(key) ?? 0) / iterations;
    const gone = 1 - survival;
    return {
      position,
      tier,
      probabilityAtLeastOneSurvives: round(survival),
      probabilityTierGone: round(gone),
      label: gone >= 0.75 ? "LIKELY GONE" : gone >= 0.45 ? "AT RISK" : "LIKELY SAFE"
    };
  });

  const likelyGoneBeforeNextPick = watchedPlayers
    .map((player) => ({ playerId: player.id, probability: playerForecasts[player.id]?.takenBeforeNextPick ?? 0 }))
    .filter((entry) => entry.probability >= 0.55)
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 8);
  const likelyMakeItBack = watchedPlayers
    .map((player) => ({ playerId: player.id, probability: playerForecasts[player.id]?.availableNextPick ?? 0 }))
    .filter((entry) => entry.probability >= 0.55)
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 8);

  return {
    iterations,
    generatedAt: new Date().toISOString(),
    nextPick,
    futureUserPicks,
    seed,
    availabilityByPlayerId: Object.fromEntries(Object.entries(playerForecasts).map(([playerId, forecast]) => [playerId, forecast.availableNextPick])),
    positionAvailability: Object.fromEntries(POSITIONS.map((position) => [position, round(positionForecasts[position].expectedBeforeNextPick)])),
    playerForecasts,
    likelyGoneBeforeNextPick,
    likelyMakeItBack,
    positionForecasts,
    tierSurvival,
    expectedBestAtNextPick: finalizeExpectedBest(expectedBest),
    notes: [
      `Simulated remaining draft from pick #${currentPick}.`,
      `Locked ${state.picks.length} real picks and all current rosters.`,
      "Opponent picks use consensus, PPG, VOR, need, depth, scarcity, tier, draft value, confidence, and controlled randomness."
    ]
  };
}

function chooseWeightedOpponentPick({
  available,
  drafted,
  teamSlot,
  round,
  overall,
  rosters,
  state,
  replacement,
  scarcityByPosition,
  random
}: {
  available: Player[];
  drafted: Set<string>;
  teamSlot: number;
  round: number;
  overall: number;
  rosters: Record<number, SimRoster>;
  state: DraftState;
  replacement: Record<Position, number>;
  scarcityByPosition: Record<Position, ReturnType<typeof calculatePositionScarcity>>;
  random: () => number;
}): Player | undefined {
  const roster = rosters[teamSlot];
  const maximums = getPositionMaximums(state.settings);
  const pool = available
    .filter((player) => !drafted.has(player.id) && roster.counts[player.position] < maximums[player.position])
    .slice(0, Math.min(36, available.length));
  if (pool.length === 0) return undefined;

  const weights = pool.map((player) => {
    const ppg = getProjectedPpg(player);
    const vor = ppg - replacement[player.position];
    const consensus = getConsensusRank(player) ?? 240;
    const tier = getConsensusTier(player) ?? 9;
    const sourceConfidence = (player.consensusConfidence ?? 60) / 100;
    const need = needScore(roster, player.position, state);
    const depth = depthScore(roster, player.position);
    const scarcity = scarcityByPosition[player.position].scarcityScore / 100;
    const draftValue = Math.max(-1, Math.min(1.5, (consensus - overall) / 18));
    const earlyWeight = round <= 4 ? 1 : round <= 9 ? 0.72 : 0.45;
    const middleNeedWeight = round <= 4 ? 0.45 : round <= 9 ? 0.85 : 1.1;
    const lateSpecialTeams = (player.position === "K" || player.position === "DST") && round < 12 ? -1.25 : 0;
    const maxPressure = roster.counts[player.position] >= maximums[player.position] - 1 ? -0.35 : 0;
    const raw =
      normalizeInverse(consensus, 1, 220) * 2.1 * earlyWeight +
      normalize(ppg, 4, 22) * 1.25 +
      normalize(vor, -3, 8) * 1.5 +
      need * 1.65 * middleNeedWeight +
      depth * 0.45 +
      scarcity * 0.75 +
      draftValue * 0.85 +
      normalizeInverse(tier, 1, 8) * 0.55 +
      sourceConfidence * 0.3 +
      lateSpecialTeams +
      maxPressure +
      random() * 0.55;
    return Math.max(0.02, Math.exp(raw));
  });

  const total = weights.reduce((sum, value) => sum + value, 0);
  let draw = random() * total;
  for (let index = 0; index < pool.length; index += 1) {
    draw -= weights[index];
    if (draw <= 0) return pool[index];
  }
  return pool.at(-1);
}

function buildSimRosters(players: Player[], state: DraftState): Record<number, SimRoster> {
  const playerById = new Map(players.map((player) => [player.id, player]));
  return Object.fromEntries(
    Array.from({ length: state.settings.teamCount }, (_, index) => {
      const teamSlot = index + 1;
      const playerIds = state.picks.filter((pick) => pick.teamSlot === teamSlot).map((pick) => pick.playerId);
      const counts = Object.fromEntries(POSITIONS.map((position) => [position, 0])) as Record<Position, number>;
      for (const id of playerIds) {
        const player = playerById.get(id);
        if (player) counts[player.position] += 1;
      }
      return [teamSlot, { counts, playerIds }];
    })
  );
}

function recordFuturePickAvailability(
  players: Player[],
  drafted: Set<string>,
  pick: number,
  accumulator: Map<string, Map<number, number>>
): void {
  for (const player of players) {
    if (!accumulator.has(player.id)) accumulator.set(player.id, new Map());
    if (!drafted.has(player.id)) {
      const future = accumulator.get(player.id)!;
      future.set(pick, (future.get(pick) ?? 0) + 1);
    }
  }
}

function recordExpectedBestAtPick(
  players: Player[],
  drafted: Set<string>,
  replacement: Record<Position, number>,
  accumulator: Record<Position, { count: number; ppg: number; vor: number; rank: number; ids: Record<string, number> }>
): void {
  for (const position of POSITIONS) {
    const best = players
      .filter((player) => !drafted.has(player.id) && player.position === position)
      .sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a))[0];
    if (!best) continue;
    accumulator[position].count += 1;
    accumulator[position].ppg += getProjectedPpg(best);
    accumulator[position].vor += getProjectedPpg(best) - replacement[position];
    accumulator[position].rank += getConsensusRank(best) ?? 240;
    accumulator[position].ids[best.id] = (accumulator[position].ids[best.id] ?? 0) + 1;
  }
}

function createExpectedBestAccumulator() {
  return Object.fromEntries(
    POSITIONS.map((position) => [position, { count: 0, ppg: 0, vor: 0, rank: 0, ids: {} as Record<string, number> }])
  ) as Record<Position, { count: number; ppg: number; vor: number; rank: number; ids: Record<string, number> }>;
}

function finalizeExpectedBest(
  accumulator: Record<Position, { count: number; ppg: number; vor: number; rank: number; ids: Record<string, number> }>
): Partial<Record<Position, ExpectedBestPositionOption>> {
  return Object.fromEntries(
    POSITIONS.map((position) => {
      const item = accumulator[position];
      if (!item.count) return [position, { position }];
      const playerId = Object.entries(item.ids).sort((a, b) => b[1] - a[1])[0]?.[0];
      return [
        position,
        {
          position,
          playerId,
          projectedPpg: round(item.ppg / item.count),
          vor: round(item.vor / item.count),
          consensusRank: round(item.rank / item.count)
        }
      ];
    })
  ) as Partial<Record<Position, ExpectedBestPositionOption>>;
}

function buildTierKeys(players: Player[]): string[] {
  return [...new Set(players.slice(0, 80).flatMap((player) => {
    const tier = getConsensusTier(player);
    if (!tier || tier > 5) return [];
    return [`${player.position}:${tier}`];
  }))];
}

function needScore(roster: SimRoster, position: Position, state: DraftState): number {
  const starters = getStarterSlots(state.settings);
  const starterVacancy = Math.max(0, starters[position] - roster.counts[position]);
  if (starterVacancy > 0) return 1;
  if (FLEX_POSITIONS.includes(position)) {
    const extraFlexDepth = FLEX_POSITIONS.reduce((total, pos) => total + Math.max(0, roster.counts[pos] - starters[pos]), 0);
    if (extraFlexDepth < state.settings.flex) return 0.82;
    if (roster.counts[position] < starters[position] + 2) return 0.52;
  }
  if (position === "QB" && roster.counts.QB < 2) return 0.48;
  if (position === "TE" && roster.counts.TE < 2) return 0.42;
  if ((position === "K" || position === "DST") && roster.counts[position] < starters[position]) return 0.68;
  return 0.16;
}

function depthScore(roster: SimRoster, position: Position): number {
  if (position === "RB" || position === "WR") return roster.counts[position] < 4 ? 0.65 : 0.2;
  if (position === "QB" || position === "TE") return roster.counts[position] < 2 ? 0.45 : 0.15;
  return roster.counts[position] === 0 ? 0.55 : 0.05;
}

function mostCommonRound(picks: number[], teamCount: number): number | undefined {
  if (picks.length === 0) return undefined;
  const counts = new Map<number, number>();
  for (const pick of picks) {
    const round = Math.ceil(pick / teamCount);
    counts.set(round, (counts.get(round) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

function percentile(sortedValues: number[], pct: number): number {
  if (sortedValues.length === 0) return 0;
  const index = Math.max(0, Math.min(sortedValues.length - 1, Math.round((sortedValues.length - 1) * pct)));
  return sortedValues[index];
}

function average(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / Math.max(1, values.length);
}

function normalize(value: number, min: number, max: number): number {
  if (max - min <= 0) return 0.5;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

function normalizeInverse(value: number, min: number, max: number): number {
  return 1 - normalize(value, min, max);
}

function mulberry32(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

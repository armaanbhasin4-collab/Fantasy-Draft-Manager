import { defaultLeagueSettings, getDraftRounds, getPositionMaximums, getStarterSlots, normalizeSettings } from "./settings";
import { LIVE_TEAM_COUNT, USER_SLOT } from "./league";
import { FLEX_POSITIONS, POSITIONS, type DraftPick, type DraftState, type Player, type Position, type PositionRunSignal, type TeamRoster } from "./types";

export function createInitialDraftState(overrides: Partial<DraftState> = {}): DraftState {
  return {
    userSlot: USER_SLOT,
    settings: normalizeSettings(overrides.settings ?? defaultLeagueSettings),
    picks: overrides.picks ?? [],
    wishlistIds: overrides.wishlistIds ?? [],
    manualMode: overrides.manualMode ?? true,
    espnConnected: overrides.espnConnected ?? false,
    dataLastRefreshed: overrides.dataLastRefreshed
  };
}

export function getPickMeta(overall: number, teamCount: number) {
  const round = Math.ceil(overall / teamCount);
  const pickInRound = ((overall - 1) % teamCount) + 1;
  const teamSlot = round % 2 === 1 ? pickInRound : teamCount - pickInRound + 1;
  return { overall, round, pickInRound, teamSlot };
}

export function getOverallPickForSlot(round: number, slot: number, teamCount: number): number {
  const pickInRound = round % 2 === 1 ? slot : teamCount - slot + 1;
  return (round - 1) * teamCount + pickInRound;
}

export function getUserPicks(slot: number, rounds: number, teamCount: number): number[] {
  return Array.from({ length: rounds }, (_, index) => getOverallPickForSlot(index + 1, slot, teamCount));
}

export function getCurrentOverallPick(state: DraftState): number {
  return state.picks.length + 1;
}

export function getNextUserPick(state: DraftState): number | undefined {
  if (!state.userSlot) return undefined;
  const currentPick = getCurrentOverallPick(state);
  const rounds = getDraftRounds(state.settings);
  return getUserPicks(state.userSlot, rounds, state.settings.teamCount).find((pick) => pick >= currentPick);
}

export function getPicksUntilUserTurn(state: DraftState): number | undefined {
  const nextPick = getNextUserPick(state);
  if (!nextPick) return undefined;
  return Math.max(0, nextPick - getCurrentOverallPick(state));
}

export function isUserOnTheClock(state: DraftState): boolean {
  return getPicksUntilUserTurn(state) === 0;
}

export function markPlayerDrafted(state: DraftState, playerId: string, source: DraftPick["source"] = "manual", players?: Player[]): DraftState {
  if (state.picks.some((pick) => pick.playerId === playerId)) {
    throw new Error("That player has already been drafted.");
  }

  const overall = getCurrentOverallPick(state);
  const meta = getPickMeta(overall, state.settings.teamCount);
  enforcePositionMaximum(state, meta.teamSlot, playerId, players);
  const nextPick: DraftPick = {
    ...meta,
    playerId,
    source,
    pickedAt: new Date().toISOString()
  };

  return { ...state, picks: [...state.picks, nextPick], wishlistIds: state.wishlistIds.filter((id) => id !== playerId) };
}

export function undoLastPick(state: DraftState): DraftState {
  if (state.picks.length === 0) return state;
  return { ...state, picks: state.picks.slice(0, -1) };
}

export function editPick(state: DraftState, overall: number, playerId: string, players?: Player[]): DraftState {
  const target = state.picks.find((pick) => pick.overall === overall);
  if (!target) {
    throw new Error("Pick not found.");
  }

  const duplicate = state.picks.find((pick) => pick.playerId === playerId && pick.overall !== overall);
  if (duplicate) {
    throw new Error("That player is already drafted at another pick.");
  }

  const stateWithoutTarget = { ...state, picks: state.picks.filter((pick) => pick.overall !== overall) };
  enforcePositionMaximum(stateWithoutTarget, target.teamSlot, playerId, players);

  return {
    ...state,
    picks: state.picks.map((pick) =>
      pick.overall === overall ? { ...pick, playerId, pickedAt: new Date().toISOString(), source: "manual" } : pick
    ),
    wishlistIds: state.wishlistIds.filter((id) => id !== playerId)
  };
}

export function getTeamOnClock(state: DraftState): number | undefined {
  const totalPicks = state.settings.teamCount * getDraftRounds(state.settings);
  const currentPick = getCurrentOverallPick(state);
  if (currentPick > totalPicks) return undefined;
  return getPickMeta(currentPick, state.settings.teamCount).teamSlot;
}

export function resetDraft(state: DraftState): DraftState {
  return { ...state, picks: [], espnConnected: false };
}

export function getDraftedPlayerIds(state: DraftState): Set<string> {
  return new Set(state.picks.map((pick) => pick.playerId));
}

export function getAvailablePlayers(players: Player[], state: DraftState): Player[] {
  const drafted = getDraftedPlayerIds(state);
  return players.filter((player) => !drafted.has(player.id));
}

export function buildRosters(players: Player[], state: DraftState): TeamRoster[] {
  const playerById = new Map(players.map((player) => [player.id, player]));

  return Array.from({ length: state.settings.teamCount }, (_, index) => {
    const teamSlot = index + 1;
    const picks = state.picks.filter((pick) => pick.teamSlot === teamSlot);
    const rosterPlayers = picks
      .map((pick) => playerById.get(pick.playerId))
      .filter((player): player is Player => Boolean(player));
    const counts = POSITIONS.reduce<Record<Position, number>>((acc, position) => {
      acc[position] = rosterPlayers.filter((player) => player.position === position).length;
      return acc;
    }, {} as Record<Position, number>);

    return {
      teamSlot,
      isUser: state.userSlot === teamSlot,
      picks,
      players: rosterPlayers,
      counts
    };
  });
}

export function getTeamsPickingBeforeNextUserPick(state: DraftState): number[] {
  const nextPick = getNextUserPick(state);
  if (!nextPick) return [];
  const currentPick = getCurrentOverallPick(state);
  const teamSlots: number[] = [];

  for (let overall = currentPick; overall < nextPick; overall += 1) {
    const { teamSlot } = getPickMeta(overall, state.settings.teamCount);
    if (teamSlot !== state.userSlot) teamSlots.push(teamSlot);
  }

  return teamSlots;
}

export function getOpponentDemandForPosition(players: Player[], state: DraftState, position: Position): number {
  const teamsBeforeNextPick = getTeamsPickingBeforeNextUserPick(state);
  if (teamsBeforeNextPick.length === 0) return 0;

  const rosters = buildRosters(players, state);
  const starters = getStarterSlots(state.settings);
  const demand = teamsBeforeNextPick.filter((teamSlot) => {
    const roster = rosters[teamSlot - 1];
    if (!roster) return false;
    if (position === "K" || position === "DST") {
      return state.picks.length > state.settings.teamCount * 10 && roster.counts[position] < starters[position];
    }
    if (FLEX_POSITIONS.includes(position) && roster.counts[position] < starters[position]) return true;
    return roster.counts[position] < starters[position];
  }).length;

  return demand / teamsBeforeNextPick.length;
}

export function getPositionRunSignals(players: Player[], state: DraftState): PositionRunSignal[] {
  const recentWindow = Math.min(18, state.picks.length);
  if (recentWindow < 6) return [];

  const recent = state.picks.slice(-recentWindow);
  const playerById = new Map(players.map((player) => [player.id, player]));
  const expectedShare: Record<Position, number> = {
    QB: 0.09,
    RB: 0.28,
    WR: 0.36,
    TE: 0.11,
    K: 0.08,
    DST: 0.08
  };

  return POSITIONS.flatMap((position) => {
    const actual =
      recent.filter((pick) => playerById.get(pick.playerId)?.position === position).length / recentWindow;
    const expected = expectedShare[position];
    const severity = actual > expected ? Math.min(1, (actual - expected) / Math.max(0.1, expected)) : 0;
    if (severity < 0.45) return [];
    return [
      {
        position,
        label: `${position} RUN`,
        severity,
        actualShare: actual,
        expectedShare: expected,
        recommendation: severity > 0.9 ? "react" : "exploit"
      } satisfies PositionRunSignal
    ];
  }).sort((a, b) => b.severity - a.severity);
}

export function hydrateDraftState(raw: unknown): DraftState {
  if (!raw || typeof raw !== "object") return createInitialDraftState();
  const value = raw as Partial<DraftState>;
  if (value.settings?.teamCount && value.settings.teamCount !== LIVE_TEAM_COUNT) {
    return createInitialDraftState();
  }
  return createInitialDraftState({
    ...value,
    userSlot: USER_SLOT,
    settings: normalizeSettings(value.settings ?? defaultLeagueSettings),
    picks: Array.isArray(value.picks) ? value.picks : []
  });
}

function enforcePositionMaximum(state: DraftState, teamSlot: number, playerId: string, players?: Player[]): void {
  if (!players) return;
  const player = players.find((candidate) => candidate.id === playerId);
  if (!player) return;
  const maximums = getPositionMaximums(state.settings);
  const rosterCount = state.picks.filter((pick) => {
    if (pick.teamSlot !== teamSlot) return false;
    const draftedPlayer = players.find((candidate) => candidate.id === pick.playerId);
    return draftedPlayer?.position === player.position;
  }).length;

  if (rosterCount >= maximums[player.position]) {
    throw new Error(`Team ${teamSlot} has reached the ${player.position} roster maximum.`);
  }
}

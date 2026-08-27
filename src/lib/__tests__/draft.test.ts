import { describe, expect, it } from "vitest";
import {
  buildRosters,
  createInitialDraftState,
  editPick,
  getCurrentOverallPick,
  getNextUserPick,
  getOverallPickForSlot,
  getPickMeta,
  getUserPicks,
  markPlayerDrafted,
  undoLastPick
} from "../draft";
import { fallbackPlayers } from "../fallback-data";
import { FANTASY_TEAMS, LIVE_ROUNDS, LIVE_TEAM_COUNT, LIVE_TOTAL_PICKS, USER_SLOT, USER_TEAM_NAME, getFantasyTeamName } from "../league";
import { getDraftRounds, getTotalDraftPicks } from "../settings";

describe("snake draft logic", () => {
  it("locks the live league to 14 teams, 16 rounds, and slot 4", () => {
    const state = createInitialDraftState({ userSlot: 12 });
    expect(state.settings.teamCount).toBe(LIVE_TEAM_COUNT);
    expect(getDraftRounds(state.settings)).toBe(LIVE_ROUNDS);
    expect(getTotalDraftPicks(state.settings)).toBe(LIVE_TOTAL_PICKS);
    expect(state.userSlot).toBe(USER_SLOT);
    expect(getFantasyTeamName(state.userSlot)).toBe(USER_TEAM_NAME);
    expect(FANTASY_TEAMS).toHaveLength(14);
  });

  it("calculates snake-order picks for all 14 draft slots", () => {
    for (let slot = 1; slot <= LIVE_TEAM_COUNT; slot += 1) {
      const picks = getUserPicks(slot, 4, LIVE_TEAM_COUNT);
      expect(picks).toEqual([
        getOverallPickForSlot(1, slot, LIVE_TEAM_COUNT),
        getOverallPickForSlot(2, slot, LIVE_TEAM_COUNT),
        getOverallPickForSlot(3, slot, LIVE_TEAM_COUNT),
        getOverallPickForSlot(4, slot, LIVE_TEAM_COUNT)
      ]);
      expect(getPickMeta(picks[0], LIVE_TEAM_COUNT).teamSlot).toBe(slot);
      expect(getPickMeta(picks[1], LIVE_TEAM_COUNT).teamSlot).toBe(slot);
    }
  });

  it("matches the exact Olave garden pick sequence", () => {
    expect(getUserPicks(USER_SLOT, LIVE_ROUNDS, LIVE_TEAM_COUNT)).toEqual([
      4, 25, 32, 53, 60, 81, 88, 109, 116, 137, 144, 165, 172, 193, 200, 221
    ]);
    expect(getPickMeta(1, LIVE_TEAM_COUNT).teamSlot).toBe(1);
    expect(getPickMeta(4, LIVE_TEAM_COUNT).teamSlot).toBe(USER_SLOT);
    expect(getPickMeta(14, LIVE_TEAM_COUNT).teamSlot).toBe(14);
    expect(getPickMeta(15, LIVE_TEAM_COUNT).teamSlot).toBe(14);
    expect(getPickMeta(25, LIVE_TEAM_COUNT).teamSlot).toBe(USER_SLOT);
    expect(getPickMeta(28, LIVE_TEAM_COUNT).teamSlot).toBe(1);
  });

  it("calculates the next user pick from the current board", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(0, 9)) {
      state = markPlayerDrafted(state, player.id);
    }
    expect(getCurrentOverallPick(state)).toBe(10);
    expect(getNextUserPick(state)).toBe(25);
  });

  it("marks players drafted and prevents duplicates", () => {
    const player = fallbackPlayers[0];
    const state = markPlayerDrafted(createInitialDraftState(), player.id);
    expect(state.picks).toHaveLength(1);
    expect(() => markPlayerDrafted(state, player.id)).toThrow(/already/i);
  });

  it("undoes the last pick", () => {
    const state = markPlayerDrafted(createInitialDraftState(), fallbackPlayers[0].id);
    expect(undoLastPick(state).picks).toHaveLength(0);
  });

  it("undoes cleanly at the user's second selection", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(0, 25)) {
      state = markPlayerDrafted(state, player.id, "manual", fallbackPlayers);
    }
    expect(state.picks[24].overall).toBe(25);
    expect(state.picks[24].teamSlot).toBe(USER_SLOT);
    const undone = undoLastPick(state);
    expect(undone.picks).toHaveLength(24);
    expect(getNextUserPick(undone)).toBe(25);
  });

  it("edits a previous pick without allowing duplicates", () => {
    let state = createInitialDraftState();
    state = markPlayerDrafted(state, fallbackPlayers[0].id);
    state = markPlayerDrafted(state, fallbackPlayers[1].id);
    const edited = editPick(state, 1, fallbackPlayers[2].id);
    expect(edited.picks[0].playerId).toBe(fallbackPlayers[2].id);
    expect(() => editPick(edited, 1, fallbackPlayers[1].id)).toThrow(/already/i);
  });

  it("tracks opponent and user rosters by slot", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(0, 4)) {
      state = markPlayerDrafted(state, player.id);
    }
    const rosters = buildRosters(fallbackPlayers, state);
    expect(rosters).toHaveLength(14);
    expect(rosters[3].isUser).toBe(true);
    expect(rosters[3].players).toHaveLength(1);
    expect(rosters[0].players).toHaveLength(1);
  });

  it("enforces position maximums when player context is available", () => {
    const quarterbacks = fallbackPlayers.filter((player) => player.position === "QB");
    const state = createInitialDraftState({
      settings: {
        ...createInitialDraftState().settings,
        positionMaximums: {
          ...createInitialDraftState().settings.positionMaximums,
          QB: 4
        }
      },
      picks: quarterbacks.slice(0, 4).map((player, index) => ({
        overall: index + 1,
        round: 1,
        pickInRound: index + 1,
        teamSlot: 5,
        playerId: player.id,
        source: "manual" as const,
        pickedAt: "2026-08-27T00:00:00.000Z"
      }))
    });
    expect(() => markPlayerDrafted(state, quarterbacks[4].id, "manual", fallbackPlayers)).toThrow(/maximum/i);
  });
});

import { describe, expect, it } from "vitest";
import { createInitialDraftState, markPlayerDrafted } from "../draft";
import { fallbackPlayers } from "../fallback-data";
import { runMonteCarloDraft } from "../simulation";

describe("Monte Carlo draft forecasting", () => {
  it("is reproducible with a fixed seed", () => {
    const state = createInitialDraftState();
    const first = runMonteCarloDraft(fallbackPlayers, state, { iterations: 50, seed: 1234 });
    const second = runMonteCarloDraft(fallbackPlayers, state, { iterations: 50, seed: 1234 });
    const playerId = fallbackPlayers[0].id;
    expect(first.playerForecasts[playerId].availableNextPick).toBe(second.playerForecasts[playerId].availableNextPick);
    expect(first.likelyGoneBeforeNextPick).toEqual(second.likelyGoneBeforeNextPick);
  });

  it("starts from the current real draft state", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(0, 10)) {
      state = markPlayerDrafted(state, player.id, "manual", fallbackPlayers);
    }
    const result = runMonteCarloDraft(fallbackPlayers, state, { iterations: 50, seed: 99 });
    expect(result.notes[0]).toContain("pick #11");
    expect(result.playerForecasts[fallbackPlayers[0].id]).toBeUndefined();
  });

  it("calculates availability and tier survival percentages", () => {
    const state = createInitialDraftState();
    const result = runMonteCarloDraft(fallbackPlayers, state, { iterations: 50, seed: 42 });
    const playerId = fallbackPlayers[0].id;
    expect(result.playerForecasts[playerId].availableNextPick).toBeGreaterThanOrEqual(0);
    expect(result.playerForecasts[playerId].availableNextPick).toBeLessThanOrEqual(1);
    expect(result.tierSurvival.length).toBeGreaterThan(0);
    expect(result.positionForecasts.RB.expectedBeforeNextPick).toBeGreaterThanOrEqual(0);
  });
});

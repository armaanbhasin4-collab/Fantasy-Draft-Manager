import { describe, expect, it } from "vitest";
import { createInitialDraftState, markPlayerDrafted } from "../draft";
import { fallbackPlayers } from "../fallback-data";
import {
  calculateRecommendations,
  calculateReplacementLevels,
  estimateChanceAvailableAtNextPick
} from "../recommendations";

describe("recommendation engine", () => {
  it("calculates replacement levels by position", () => {
    const state = createInitialDraftState({ userSlot: 6 });
    const levels = calculateReplacementLevels(fallbackPlayers, state);
    expect(levels.RB).toBeGreaterThan(0);
    expect(levels.WR).toBeGreaterThan(0);
    expect(levels.QB).toBeGreaterThan(0);
  });

  it("orders recommendations by draft score rather than raw projection only", () => {
    const state = createInitialDraftState({ userSlot: 8 });
    const recommendations = calculateRecommendations(fallbackPlayers, state, { limit: 10 });
    expect(recommendations).toHaveLength(10);
    expect(recommendations[0].draftScore).toBeGreaterThanOrEqual(recommendations[1].draftScore);
    expect(recommendations[0].reasons.length).toBeGreaterThan(0);
  });

  it("responds to positional scarcity after a run", () => {
    let state = createInitialDraftState({ userSlot: 12 });
    const rbIds = fallbackPlayers.filter((player) => player.position === "RB").slice(0, 8).map((player) => player.id);
    for (const id of rbIds) state = markPlayerDrafted(state, id);
    const recommendations = calculateRecommendations(fallbackPlayers, state, { limit: 12 });
    const topRb = recommendations.find((recommendation) => recommendation.player.position === "RB");
    expect(topRb?.reasons.join(" ")).toMatch(/RUN|tier|scarcity|position/i);
  });

  it("estimates low availability for early ADP players at a later next pick", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(-6, -1)) {
      state = markPlayerDrafted(state, player.id);
    }
    const chase = fallbackPlayers.find((player) => player.name === "Ja'Marr Chase")!;
    expect(estimateChanceAvailableAtNextPick(chase, fallbackPlayers, state)).toBeLessThan(0.5);
  });

  it("does not crash when API-style data is missing optional fields", () => {
    const barePlayers = fallbackPlayers.slice(0, 15).map((player) => ({
      ...player,
      projectedStats: undefined,
      historical: undefined,
      ecr: undefined,
      adp: undefined
    }));
    const recommendations = calculateRecommendations(barePlayers, createInitialDraftState({ userSlot: 3 }), { limit: 5 });
    expect(recommendations).toHaveLength(5);
  });
});

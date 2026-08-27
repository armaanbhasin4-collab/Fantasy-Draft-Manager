import { describe, expect, it } from "vitest";
import { calculatePlayerAnalytics, calculatePositionScarcity } from "../analytics";
import { createInitialDraftState } from "../draft";
import { fallbackPlayers } from "../fallback-data";

describe("player analytics", () => {
  it("handles missing history without penalizing by default", () => {
    const player = { ...fallbackPlayers[0], historical: undefined, historical2024: undefined, historyCoverage: undefined };
    const analytics = calculatePlayerAnalytics(player, fallbackPlayers, createInitialDraftState({ userSlot: 3 }));
    expect(analytics.trend).toBe("INSUFFICIENT HISTORY");
    expect(analytics.projectionConfidence).toBeGreaterThan(0);
  });

  it("labels source consensus levels", () => {
    const single = { ...fallbackPlayers[0], sourceCountConsensus: 1 };
    const two = { ...fallbackPlayers[0], sourceCountConsensus: 2 };
    const three = { ...fallbackPlayers[0], sourceCountConsensus: 3 };
    const state = createInitialDraftState({ userSlot: 3 });
    expect(calculatePlayerAnalytics(single, fallbackPlayers, state).consensusLabel).toBe("SINGLE SOURCE");
    expect(calculatePlayerAnalytics(two, fallbackPlayers, state).consensusLabel).toBe("2-SOURCE CONSENSUS");
    expect(calculatePlayerAnalytics(three, fallbackPlayers, state).consensusLabel).toBe("3-SOURCE CONSENSUS");
  });

  it("creates a 0-100 scarcity and depth report", () => {
    const state = createInitialDraftState({ userSlot: 6 });
    const report = calculatePositionScarcity(fallbackPlayers, state, "RB");
    expect(report.scarcityScore).toBeGreaterThanOrEqual(0);
    expect(report.scarcityScore).toBeLessThanOrEqual(100);
    expect(report.depthIndex).toBeGreaterThanOrEqual(0);
    expect(report.depthIndex).toBeLessThanOrEqual(100);
  });
});

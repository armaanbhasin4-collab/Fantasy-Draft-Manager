import { describe, expect, it } from "vitest";
import { createInitialDraftState, markPlayerDrafted } from "../draft";
import { fallbackPlayers } from "../fallback-data";
import { buildBestLegalLineup, buildTeamStrengths } from "../team-strength";

describe("team strength", () => {
  it("calculates a legal starting lineup", () => {
    const state = createInitialDraftState();
    const roster = [
      fallbackPlayers.find((player) => player.position === "QB")!,
      ...fallbackPlayers.filter((player) => player.position === "RB").slice(0, 3),
      ...fallbackPlayers.filter((player) => player.position === "WR").slice(0, 3),
      fallbackPlayers.find((player) => player.position === "TE")!,
      fallbackPlayers.find((player) => player.position === "DST")!,
      fallbackPlayers.find((player) => player.position === "K")!
    ];
    const lineup = buildBestLegalLineup(roster, fallbackPlayers, state);
    expect(lineup.starters.QB?.position).toBe("QB");
    expect(lineup.starters.RB1?.position).toBe("RB");
    expect(lineup.starters.RB2?.position).toBe("RB");
    expect(lineup.starters.FLEX?.position).toMatch(/RB|WR|TE/);
    expect(lineup.projectedStarterPpg).toBeGreaterThan(0);
  });

  it("builds league power rankings from real draft state", () => {
    let state = createInitialDraftState();
    for (const player of fallbackPlayers.slice(0, 24)) {
      state = markPlayerDrafted(state, player.id, "manual", fallbackPlayers);
    }
    const strengths = buildTeamStrengths(fallbackPlayers, state);
    expect(strengths).toHaveLength(14);
    expect(strengths[0].strengthScore).toBeGreaterThanOrEqual(strengths[1].strengthScore);
    expect(strengths.find((team) => team.isUser)?.teamSlot).toBe(4);
  });
});

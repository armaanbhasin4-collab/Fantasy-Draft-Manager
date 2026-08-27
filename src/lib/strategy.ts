import { getOverallPickForSlot, getUserPicks } from "./draft";
import { getDraftRounds } from "./settings";
import type { LeagueSettings, Player, Position } from "./types";

export interface DraftPositionPlan {
  slot: number;
  selections: number[];
  roundOneTargets: Player[];
  roundTwoScenarios: Player[];
  considerations: string[];
}

export function buildDraftPositionPlans(players: Player[], settings: LeagueSettings): DraftPositionPlan[] {
  const rounds = Math.min(8, getDraftRounds(settings));
  const board = players.slice().sort((a, b) => (a.adp ?? a.ecr ?? 999) - (b.adp ?? b.ecr ?? 999));

  return Array.from({ length: settings.teamCount }, (_, index) => {
    const slot = index + 1;
    const selections = getUserPicks(slot, rounds, settings.teamCount);
    const firstPick = getOverallPickForSlot(1, slot, settings.teamCount);
    const secondPick = selections[1] ?? firstPick + settings.teamCount;
    const roundOneTargets = likelyAvailable(board, firstPick, 8).slice(0, 5);
    const roundTwoScenarios = likelyAvailable(board, secondPick, 12)
      .filter((player) => !roundOneTargets.some((target) => target.id === player.id))
      .slice(0, 6);

    return {
      slot,
      selections,
      roundOneTargets,
      roundTwoScenarios,
      considerations: buildConsiderations(slot, selections, roundOneTargets, roundTwoScenarios, settings.teamCount)
    };
  });
}

function likelyAvailable(board: Player[], pick: number, spread: number): Player[] {
  return board
    .filter((player) => {
      const market = player.espnAdp ?? player.adp ?? player.ecr ?? 999;
      return market >= pick - spread && market <= pick + spread * 1.8;
    })
    .sort((a, b) => (a.adp ?? a.ecr ?? 999) - (b.adp ?? b.ecr ?? 999));
}

function buildConsiderations(
  slot: number,
  selections: number[],
  roundOneTargets: Player[],
  roundTwoScenarios: Player[],
  teamCount: number
): string[] {
  const first = selections[0];
  const second = selections[1];
  const gap = second ? second - first : teamCount;
  const firstPositions = countPositions(roundOneTargets);
  const secondPositions = countPositions(roundTwoScenarios);
  const notes: string[] = [];

  if (slot <= 3) notes.push("Early elite tier access, then a long wait before Round 2.");
  else if (slot >= teamCount - 2) notes.push("Turn pick can pair correlated values, but runs can drain a tier quickly.");
  else notes.push("Middle slot keeps waits shorter and supports flexible value drafting.");

  if ((firstPositions.RB ?? 0) >= 2) notes.push("Round 1 market is RB-heavy here, so compare RB scarcity against elite WR value.");
  if ((firstPositions.WR ?? 0) >= 2) notes.push("Round 1 market is WR-heavy here, so avoid forcing RB unless the tier is about to drop.");
  if ((secondPositions.QB ?? 0) >= 2) notes.push("Round 2/3 may include a premium QB decision; wait only if the fallback tier is acceptable.");
  if (gap >= teamCount + 4) notes.push("Availability risk matters more from this slot because long gaps magnify positional runs.");

  return notes.slice(0, 4);
}

function countPositions(players: Player[]): Partial<Record<Position, number>> {
  return players.reduce<Partial<Record<Position, number>>>((acc, player) => {
    acc[player.position] = (acc[player.position] ?? 0) + 1;
    return acc;
  }, {});
}

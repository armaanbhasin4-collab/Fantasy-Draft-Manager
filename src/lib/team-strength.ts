import { calculateReplacementPpgByPosition, calculateVor, getProjectedPpg } from "./analytics";
import { buildRosters } from "./draft";
import { FLEX_POSITIONS, POSITIONS, type DraftState, type Player, type Position } from "./types";

export interface TeamLineup {
  starters: Partial<Record<"QB" | "RB1" | "RB2" | "WR1" | "WR2" | "TE" | "FLEX" | "K" | "DST", Player>>;
  bench: Player[];
  projectedStarterPpg: number;
  totalRosterPpg: number;
  starterVor: number;
  totalVor: number;
}

export interface TeamStrength {
  teamSlot: number;
  isUser: boolean;
  strengthScore: number;
  projectedStarterPpg: number;
  totalRosterPpg: number;
  starterVor: number;
  totalVor: number;
  draftValue: number;
  majorNeed: Position | "NONE";
  lineup: TeamLineup;
}

export function buildBestLegalLineup(rosterPlayers: Player[], allPlayers: Player[], state: DraftState): TeamLineup {
  const used = new Set<string>();
  const starters: TeamLineup["starters"] = {};

  starters.QB = takeBest(rosterPlayers, used, "QB");
  starters.RB1 = takeBest(rosterPlayers, used, "RB");
  starters.RB2 = takeBest(rosterPlayers, used, "RB");
  starters.WR1 = takeBest(rosterPlayers, used, "WR");
  starters.WR2 = takeBest(rosterPlayers, used, "WR");
  starters.TE = takeBest(rosterPlayers, used, "TE");
  starters.FLEX = takeBest(rosterPlayers, used, ...FLEX_POSITIONS);
  starters.DST = takeBest(rosterPlayers, used, "DST");
  starters.K = takeBest(rosterPlayers, used, "K");

  const starterPlayers = Object.values(starters).filter((player): player is Player => Boolean(player));
  const bench = rosterPlayers.filter((player) => !used.has(player.id)).sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a));
  const replacement = calculateReplacementPpgByPosition(allPlayers, state);

  return {
    starters,
    bench,
    projectedStarterPpg: sum(starterPlayers.map(getProjectedPpg)),
    totalRosterPpg: sum(rosterPlayers.map(getProjectedPpg)),
    starterVor: sum(starterPlayers.map((player) => getProjectedPpg(player) - replacement[player.position])),
    totalVor: sum(rosterPlayers.map((player) => getProjectedPpg(player) - replacement[player.position]))
  };
}

export function buildTeamStrengths(players: Player[], state: DraftState): TeamStrength[] {
  const rosters = buildRosters(players, state);
  const strengths = rosters.map((roster) => {
    const lineup = buildBestLegalLineup(roster.players, players, state);
    const draftValue = roster.players.reduce((total, player, index) => {
      const expected = player.consensusRank ?? player.ecr ?? player.adp ?? 180;
      const actual = roster.picks[index]?.overall ?? expected;
      return total + Math.max(-20, Math.min(30, expected - actual));
    }, 0);
    const depthScore = Math.min(100, lineup.bench.slice(0, 4).reduce((total, player) => total + Math.max(0, calculateVor(player, players, state)), 0) * 7);
    const balanceScore = calculateBalanceScore(roster.players);
    const starterScore = Math.min(100, lineup.projectedStarterPpg * 3.5);
    const vorScore = Math.max(0, Math.min(100, 45 + lineup.totalVor * 5));
    const valueScore = Math.max(0, Math.min(100, 50 + draftValue));
    const strengthScore = Math.round(starterScore * 0.4 + vorScore * 0.2 + depthScore * 0.15 + valueScore * 0.1 + balanceScore * 0.1 + 75 * 0.05);

    return {
      teamSlot: roster.teamSlot,
      isUser: roster.isUser,
      strengthScore,
      projectedStarterPpg: lineup.projectedStarterPpg,
      totalRosterPpg: lineup.totalRosterPpg,
      starterVor: lineup.starterVor,
      totalVor: lineup.totalVor,
      draftValue,
      majorNeed: majorNeed(roster.players),
      lineup
    };
  });

  return strengths.sort((a, b) => b.strengthScore - a.strengthScore);
}

function takeBest(rosterPlayers: Player[], used: Set<string>, ...positions: Position[]): Player | undefined {
  const best = rosterPlayers
    .filter((player) => !used.has(player.id) && positions.includes(player.position))
    .sort((a, b) => getProjectedPpg(b) - getProjectedPpg(a))[0];
  if (best) used.add(best.id);
  return best;
}

function majorNeed(players: Player[]): Position | "NONE" {
  const counts = Object.fromEntries(POSITIONS.map((position) => [position, players.filter((player) => player.position === position).length])) as Record<
    Position,
    number
  >;
  if (counts.QB < 1) return "QB";
  if (counts.RB < 2) return "RB";
  if (counts.WR < 2) return "WR";
  if (counts.TE < 1) return "TE";
  if (counts.DST < 1) return "DST";
  if (counts.K < 1) return "K";
  return "NONE";
}

function calculateBalanceScore(players: Player[]): number {
  if (players.length === 0) return 65;
  const counts = Object.fromEntries(POSITIONS.map((position) => [position, players.filter((player) => player.position === position).length])) as Record<
    Position,
    number
  >;
  let score = 100;
  if (counts.QB > 2) score -= 12;
  if (counts.RB < 2) score -= 18;
  if (counts.WR < 2) score -= 18;
  if (counts.TE > 2) score -= 8;
  if (counts.K > 1) score -= 10;
  if (counts.DST > 1) score -= 10;
  return Math.max(20, score);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

import type { HistoricalStats, Position } from "@/src/lib/types";
import { POSITIONS } from "@/src/lib/types";
import { parseCsv, toNumber } from "./csv";

const NFLVERSE_2025_REGULAR_SEASON =
  "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_reg_2025.csv";

export interface HistoricalPlayerRow {
  name: string;
  position: Position;
  team?: string;
  historical: HistoricalStats;
}

export async function fetchNflverseHistoricalStats(): Promise<{ rows: HistoricalPlayerRow[]; warning?: string }> {
  try {
    const response = await fetch(NFLVERSE_2025_REGULAR_SEASON, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`nflverse player stats failed with ${response.status}.`);
    }

    const csv = await response.text();
    const rows = parseCsv(csv).flatMap((row) => normalizeHistoricalRow(row));
    return { rows };
  } catch (error) {
    return { rows: [], warning: error instanceof Error ? error.message : String(error) };
  }
}

function normalizeHistoricalRow(row: Record<string, string>): HistoricalPlayerRow[] {
  const name = row.player_display_name || row.player_name || row.name;
  const position = normalizePosition(row.position || row.position_group);
  if (!name || !position) return [];

  const games = toNumber(row.games) ?? toNumber(row.games_played) ?? 17;
  const fantasyPoints =
    toNumber(row.fantasy_points_ppr) ??
    toNumber(row.fantasy_points) ??
    calculateFantasyPoints(row, position);

  return [
    {
      name,
      position,
      team: row.team || row.recent_team,
      historical: {
        season: 2025,
        games,
        fantasyPoints,
        fantasyPointsPerGame: games > 0 ? fantasyPoints / games : fantasyPoints,
        passAttempts: toNumber(row.attempts),
        passYards: toNumber(row.passing_yards),
        passTds: toNumber(row.passing_tds),
        interceptions: toNumber(row.interceptions),
        carries: toNumber(row.carries),
        rushYards: toNumber(row.rushing_yards),
        rushTds: toNumber(row.rushing_tds),
        targets: toNumber(row.targets),
        receptions: toNumber(row.receptions),
        receivingYards: toNumber(row.receiving_yards),
        receivingTds: toNumber(row.receiving_tds)
      }
    }
  ];
}

function calculateFantasyPoints(row: Record<string, string>, position: Position): number {
  if (position === "K" || position === "DST") return 0;
  return (
    (toNumber(row.passing_yards) ?? 0) / 25 +
    (toNumber(row.passing_tds) ?? 0) * 4 -
    (toNumber(row.interceptions) ?? 0) * 2 +
    (toNumber(row.rushing_yards) ?? 0) / 10 +
    (toNumber(row.rushing_tds) ?? 0) * 6 +
    (toNumber(row.receptions) ?? 0) +
    (toNumber(row.receiving_yards) ?? 0) / 10 +
    (toNumber(row.receiving_tds) ?? 0) * 6
  );
}

function normalizePosition(value: string): Position | undefined {
  const upper = value.toUpperCase();
  if (upper === "DEF") return "DST";
  return POSITIONS.find((position) => position === upper);
}

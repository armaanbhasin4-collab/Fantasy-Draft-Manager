import { fallbackPlayers } from "@/src/lib/fallback-data";
import type { Player, Position, ProjectionStats } from "@/src/lib/types";
import { POSITIONS } from "@/src/lib/types";
import { toNumber } from "./csv";

const DEFAULT_BASE_URL = "https://api.fantasypros.com/public/v2/json";

export interface FantasyProsFetchResult {
  players: Player[];
  warning?: string;
}

export async function fetchFantasyProsPlayers(apiKey = process.env.FANTASYPROS_API_KEY): Promise<FantasyProsFetchResult> {
  if (!apiKey) {
    return { players: [], warning: "FantasyPros API key is not configured." };
  }

  const baseUrl = process.env.FANTASYPROS_BASE_URL ?? DEFAULT_BASE_URL;

  try {
    const [projections, rankings] = await Promise.all([
      Promise.all(POSITIONS.map((position) => fetchProjectionPosition(baseUrl, apiKey, position))),
      Promise.all(POSITIONS.map((position) => fetchRankingPosition(baseUrl, apiKey, position)))
    ]);

    const rankingMap = new Map(rankings.flat().map((ranking) => [ranking.key, ranking]));
    const players = projections
      .flat()
      .map((player) => {
        const ranking = rankingMap.get(keyFor(player.name, player.position));
        return {
          ...player,
          ecr: ranking?.ecr ?? player.ecr,
          adp: ranking?.adp ?? player.adp,
          tier: player.tier ?? tierFor(player.position, ranking?.positionalRank ?? player.positionalRank ?? 99)
        };
      })
      .filter((player) => player.name && player.position);

    if (players.length === 0) {
      return { players: [], warning: "FantasyPros returned no usable NFL draft players." };
    }

    return { players };
  } catch (error) {
    return { players: [], warning: redactSecret(error instanceof Error ? error.message : String(error), apiKey) };
  }
}

async function fetchProjectionPosition(baseUrl: string, apiKey: string, position: Position): Promise<Player[]> {
  const url = `${baseUrl}/nfl/2026/projections?position=${position}&week=0`;
  const response = await fetch(url, {
    headers: { "x-api-key": apiKey },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`FantasyPros projections ${position} failed with ${response.status}.`);
  }

  const payload = (await response.json()) as { players?: unknown[] };
  return (payload.players ?? []).flatMap((entry) => normalizeProjection(entry, position));
}

async function fetchRankingPosition(baseUrl: string, apiKey: string, position: Position) {
  const url = `${baseUrl}/nfl/2026/consensus-rankings?position=${position}&type=draft&scoring=PPR`;
  const response = await fetch(url, {
    headers: { "x-api-key": apiKey },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`FantasyPros rankings ${position} failed with ${response.status}.`);
  }

  const payload = (await response.json()) as Record<string, unknown>;
  return extractRankings(payload, position);
}

function normalizeProjection(entry: unknown, fallbackPosition: Position): Player[] {
  if (!entry || typeof entry !== "object") return [];
  const value = entry as Record<string, unknown>;
  const rawStats = Array.isArray(value.stats) ? (value.stats[0] as Record<string, unknown> | undefined) : undefined;
  const position = normalizePosition(String(value.position_id ?? value.position ?? fallbackPosition));
  if (!position) return [];

  const projectedStats: ProjectionStats = {
    passAttempts: toNumber(rawStats?.pass_att),
    passYards: toNumber(rawStats?.pass_yds),
    passTds: toNumber(rawStats?.pass_tds),
    interceptions: toNumber(rawStats?.pass_ints),
    carries: toNumber(rawStats?.rush_att),
    rushYards: toNumber(rawStats?.rush_yds),
    rushTds: toNumber(rawStats?.rush_tds),
    targets: toNumber(rawStats?.rec_tgt),
    receptions: toNumber(rawStats?.rec),
    receivingYards: toNumber(rawStats?.rec_yds),
    receivingTds: toNumber(rawStats?.rec_tds)
  };

  const name = String(value.name ?? value.player_name ?? "");
  if (!name) return [];
  const projectedPoints =
    toNumber(rawStats?.points_ppr) ?? toNumber(rawStats?.points_half) ?? toNumber(rawStats?.points) ?? fallbackProjection(name, position);
  const positionalRank = toNumber(value.rank) ?? toNumber(value.pos_rank);

  return [
    {
      id: `fp-${String(value.fpid ?? value.player_id ?? keyFor(name, position))}`,
      name,
      team: String(value.team_id ?? value.team ?? "FA"),
      position,
      projectedPoints,
      projectedStats,
      positionalRank,
      tier: tierFor(position, positionalRank ?? 99),
      status: "Healthy",
      sourceNotes: ["FantasyPros projections"],
      updatedAt: new Date().toISOString()
    }
  ];
}

function extractRankings(payload: Record<string, unknown>, position: Position) {
  const rankings = payload.rankings;
  const candidates = Array.isArray(rankings)
    ? rankings
    : rankings && typeof rankings === "object"
      ? Object.values(rankings as Record<string, unknown>).flatMap((value) => (Array.isArray(value) ? value : [value]))
      : [];

  return candidates.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const value = entry as Record<string, unknown>;
    const name = String(value.player_name ?? value.name ?? "");
    const normalizedPosition = normalizePosition(String(value.position_id ?? value.position ?? position));
    if (!name || !normalizedPosition) return [];
    const ecr = toNumber(value.rank_ecr) ?? toNumber(value.ecr) ?? toNumber(value.rank);
    const positionalRank = toNumber(value.pos_rank) ?? toNumber(value.position_rank);
    const adp = toNumber(value.adp);
    return [
      {
        key: keyFor(name, normalizedPosition),
        ecr,
        adp,
        positionalRank
      }
    ];
  });
}

function normalizePosition(value: string): Position | undefined {
  const upper = value.toUpperCase();
  if (upper === "DEF") return "DST";
  return POSITIONS.find((position) => position === upper);
}

function fallbackProjection(name: string, position: Position): number {
  return fallbackPlayers.find((player) => player.name.toLowerCase() === name.toLowerCase() && player.position === position)?.projectedPoints ?? 0;
}

function keyFor(name: string, position: Position): string {
  return `${position}:${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
}

function tierFor(position: Position, rank: number): number {
  if (position === "QB") return rank <= 3 ? 1 : rank <= 8 ? 2 : rank <= 14 ? 3 : rank <= 24 ? 4 : 5;
  if (position === "RB") return rank <= 5 ? 1 : rank <= 14 ? 2 : rank <= 28 ? 3 : rank <= 48 ? 4 : 5;
  if (position === "WR") return rank <= 6 ? 1 : rank <= 18 ? 2 : rank <= 36 ? 3 : rank <= 60 ? 4 : 5;
  if (position === "TE") return rank <= 3 ? 1 : rank <= 9 ? 2 : rank <= 18 ? 3 : rank <= 28 ? 4 : 5;
  return rank <= 5 ? 1 : rank <= 12 ? 2 : 3;
}

function redactSecret(message: string, secret: string): string {
  return message.replaceAll(secret, "[redacted]");
}

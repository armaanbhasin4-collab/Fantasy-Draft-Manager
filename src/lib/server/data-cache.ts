import { promises as fs } from "fs";
import path from "path";
import { fallbackPlayers } from "@/src/lib/fallback-data";
import type { DataRefreshResult, DataSourceStatus, Player, Position } from "@/src/lib/types";
import { loadAdpImport } from "./providers/adp";
import { loadConsensusImport } from "./providers/consensus";
import { fetchFantasyProsPlayers } from "./providers/fantasypros";
import { fetchNflverseHistoricalStats } from "./providers/nflverse";

const CACHE_FILE = path.join(process.cwd(), "data", "cache", "player-cache.json");

export async function loadPlayerData(): Promise<DataRefreshResult> {
  const refreshedAt = new Date().toISOString();
  const [consensus, adp] = await Promise.all([loadConsensusImport(), loadAdpImport()]);

  if (consensus.players.length > 0) {
    return {
      players: mergePlayers(consensus.players, [], [], adp.rows),
      statuses: [
        {
          name: "Consensus CSV",
          state: "connected",
          lastUpdated: refreshedAt,
          detail: `${consensus.players.length} players loaded from data/imports/consensus.csv.`
        },
        {
          name: "ADP CSV",
          state: adp.rows.length > 0 ? "connected" : "unavailable",
          lastUpdated: adp.rows.length > 0 ? refreshedAt : undefined,
          detail: adp.warning ?? `${adp.rows.length} ADP rows loaded from data/imports/adp.csv.`
        },
        {
          name: "Local fallback",
          state: "connected",
          lastUpdated: fallbackPlayers[0]?.updatedAt,
          detail: "Bundled local board remains available if the import is removed."
        },
        {
          name: "FantasyPros",
          state: "unavailable",
          detail: "Skipped for live local load; consensus CSV is active."
        },
        {
          name: "nflverse 2025 stats",
          state: "unavailable",
          detail: "Skipped for live local load; CSV history fields are active."
        }
      ],
      refreshedAt,
      warnings: [consensus.warning, adp.warning].filter(Boolean) as string[],
      usedCache: false
    };
  }

  const cached = await readCache();
  if (cached) return { ...cached, usedCache: true };

  return {
    players: fallbackPlayers,
    statuses: [
      {
        name: "Local fallback",
        state: "connected",
        lastUpdated: fallbackPlayers[0]?.updatedAt,
        detail: "Bundled local board is loaded."
      },
      {
        name: "Consensus CSV",
        state: "unavailable",
        detail: "Place latest snapshot at data/imports/consensus.csv."
      },
      {
        name: "FantasyPros",
        state: "unavailable",
        detail: "No cached FantasyPros data yet."
      },
      {
        name: "nflverse 2025 stats",
        state: "unavailable",
        detail: "No cached nflverse data yet."
      },
      {
        name: "ADP CSV",
        state: "unavailable",
        detail: "Place imports at data/imports/adp.csv."
      }
    ],
    refreshedAt: fallbackPlayers[0]?.updatedAt ?? new Date().toISOString(),
    warnings: ["Using bundled fallback data until Refresh Data succeeds or local CSV files are imported."],
    usedCache: false
  };
}

export async function refreshPlayerData(): Promise<DataRefreshResult> {
  const refreshedAt = new Date().toISOString();
  const [consensus, fantasyPros, historical, adp] = await Promise.all([
    loadConsensusImport(),
    fetchFantasyProsPlayers(),
    fetchNflverseHistoricalStats(),
    loadAdpImport()
  ]);

  const players = mergePlayers(consensus.players, fantasyPros.players, historical.rows, adp.rows);
  const statuses: DataSourceStatus[] = [
    {
      name: "Local fallback",
      state: "connected",
      lastUpdated: fallbackPlayers[0]?.updatedAt,
      detail: "Bundled local board remains available offline."
    },
    {
      name: "Consensus CSV",
      state: consensus.players.length > 0 ? "connected" : "unavailable",
      lastUpdated: consensus.players.length > 0 ? refreshedAt : undefined,
      detail: consensus.warning ?? `${consensus.players.length} players loaded from data/imports/consensus.csv.`
    },
    {
      name: "FantasyPros",
      state: fantasyPros.players.length > 0 ? "connected" : "unavailable",
      lastUpdated: fantasyPros.players.length > 0 ? refreshedAt : undefined,
      detail: fantasyPros.warning ?? `${fantasyPros.players.length} players loaded.`
    },
    {
      name: "nflverse 2025 stats",
      state: historical.rows.length > 0 ? "connected" : "unavailable",
      lastUpdated: historical.rows.length > 0 ? refreshedAt : undefined,
      detail: historical.warning ?? `${historical.rows.length} player stat rows loaded.`
    },
    {
      name: "ADP CSV",
      state: adp.rows.length > 0 ? "connected" : "unavailable",
      lastUpdated: adp.rows.length > 0 ? refreshedAt : undefined,
      detail: adp.warning ?? `${adp.rows.length} ADP rows loaded from data/imports/adp.csv.`
    }
  ];
  const warnings = [consensus.warning, fantasyPros.warning, historical.warning, adp.warning].filter(Boolean) as string[];
  const result: DataRefreshResult = {
    players,
    statuses,
    refreshedAt,
    warnings,
    usedCache: false
  };

  await writeCache(result);
  return result;
}

function mergePlayers(
  consensusPlayers: Player[],
  fantasyProsPlayers: Player[],
  historicalRows: Array<{ name: string; position: Position; team?: string; historical: Player["historical"] }>,
  adpRows: Array<{ name: string; position: Position; team?: string; adp: number; source: string }>
): Player[] {
  const basePlayers = consensusPlayers.length ? consensusPlayers : fallbackPlayers;
  const map = new Map(basePlayers.map((player) => [keyFor(player.name, player.position), { ...player }]));

  for (const player of consensusPlayers) {
    const key = keyFor(player.name, player.position);
    const existing = map.get(key);
    map.set(key, {
      ...(existing ?? player),
      ...player,
      historical: player.historical ?? existing?.historical,
      historical2024: player.historical2024 ?? existing?.historical2024,
      sourceNotes: [...(existing?.sourceNotes ?? []), ...(player.sourceNotes ?? [])]
    });
  }

  for (const player of fantasyProsPlayers) {
    const key = keyFor(player.name, player.position);
    const existing = map.get(key);
    map.set(key, {
      ...(existing ?? player),
      ...player,
      historical: existing?.historical ?? player.historical,
      sourceNotes: [...(existing?.sourceNotes ?? []), ...(player.sourceNotes ?? [])]
    });
  }

  for (const row of historicalRows) {
    const key = keyFor(row.name, row.position);
    const existing = map.get(key);
    if (!existing) continue;
    map.set(key, {
      ...existing,
      team: row.team || existing.team,
      historical: row.historical,
      sourceNotes: [...(existing.sourceNotes ?? []), "nflverse 2025 stats"]
    });
  }

  for (const row of adpRows) {
    const key = keyFor(row.name, row.position);
    const existing = map.get(key);
    if (!existing) continue;
    map.set(key, {
      ...existing,
      team: row.team || existing.team,
      adp: row.adp,
      espnAdp: row.source.toLowerCase().includes("espn") ? row.adp : existing.espnAdp,
      sourceNotes: [...(existing.sourceNotes ?? []), `ADP: ${row.source}`]
    });
  }

  return [...map.values()].sort((a, b) => (a.consensusRank ?? a.adp ?? a.ecr ?? 999) - (b.consensusRank ?? b.adp ?? b.ecr ?? 999));
}

async function readCache(): Promise<DataRefreshResult | undefined> {
  try {
    const raw = await fs.readFile(CACHE_FILE, "utf8");
    return JSON.parse(raw) as DataRefreshResult;
  } catch {
    return undefined;
  }
}

async function writeCache(result: DataRefreshResult): Promise<void> {
  await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await fs.writeFile(CACHE_FILE, JSON.stringify(result, null, 2));
}

function keyFor(name: string, position: Position): string {
  return `${position}:${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
}

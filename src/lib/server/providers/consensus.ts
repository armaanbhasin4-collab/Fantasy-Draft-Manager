import { promises as fs } from "fs";
import path from "path";
import type { HistoricalStats, Player, Position } from "@/src/lib/types";
import { POSITIONS } from "@/src/lib/types";
import { toNumber, parseCsv } from "./csv";

export async function loadConsensusImport(): Promise<{ players: Player[]; warning?: string }> {
  const file = path.join(process.cwd(), "data", "imports", "consensus.csv");

  try {
    const csv = await fs.readFile(file, "utf8");
    return { players: parseCsv(csv).flatMap(normalizeConsensusRow) };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return { players: [], warning: "No data/imports/consensus.csv file has been imported." };
    }
    return { players: [], warning: error instanceof Error ? error.message : String(error) };
  }
}

function normalizeConsensusRow(row: Record<string, string>): Player[] {
  const position = normalizePosition(row.position);
  const name = row.player_name || row.name;
  if (!name || !position) return [];

  const projectedPpg = toNumber(row.pfn_projected_ppg_2026);
  const consensusRank = toNumber(row.consensus_rank_2026);
  const projectedPoints = projectedPpg !== undefined ? projectedPpg * 17 : 0;
  const hist2025 = buildHistory(row, 2025);
  const hist2024 = buildHistory(row, 2024);

  return [
    {
      id: row.player_key || `${position.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name,
      team: row.team || "N/A",
      position,
      bye: toNumber(row.bye_week),
      projectedPoints,
      pfnProjectedPpg: projectedPpg,
      pfnRank: toNumber(row.pfn_ppr_overall_rank_2026),
      pfnPositionRank: toNumber(row.pfn_position_rank_2026),
      fantasyProsRank: toNumber(row.fantasypros_rank_2026),
      sportingNewsRank: toNumber(row.sportingnews_rank_2026),
      consensusRank,
      consensusScore: toNumber(row.consensus_score_0_100),
      consensusRankMean: toNumber(row.consensus_rank_mean),
      consensusRankMedian: toNumber(row.consensus_rank_median),
      consensusRankStddev: toNumber(row.consensus_rank_stddev),
      consensusRankRange: toNumber(row.consensus_rank_range),
      consensusConfidence: toNumber(row.consensus_confidence),
      consensusTier: toNumber(row.consensus_tier),
      sourceCountConsensus: toNumber(row.source_count_consensus),
      adp: consensusRank,
      ecr: toNumber(row.fantasypros_rank_2026) ?? consensusRank,
      historical: hist2025,
      historical2024: hist2024,
      positionalRank: toNumber(row.pfn_position_rank_2026),
      tier: toNumber(row.consensus_tier),
      weightedRecentPpg: toNumber(row.weighted_recent_ppg),
      projectionVsRecentPpgPct: toNumber(row.proj_vs_recent_ppg_pct),
      historyCoverage: toNumber(row.history_coverage),
      sourceNotes: ["Consensus CSV"],
      updatedAt: new Date().toISOString()
    }
  ];
}

function buildHistory(row: Record<string, string>, season: 2024 | 2025): HistoricalStats | undefined {
  const fantasyPoints = toNumber(row[`hist_${season}_ppr_points`]);
  const fantasyPointsPerGame = toNumber(row[`hist_${season}_ppg`]);
  const games = toNumber(row[`hist_${season}_games`]);
  if (fantasyPoints === undefined && fantasyPointsPerGame === undefined && games === undefined) return undefined;

  return {
    season,
    games: games ?? 0,
    fantasyPoints: fantasyPoints ?? (fantasyPointsPerGame ?? 0) * (games ?? 0),
    fantasyPointsPerGame: fantasyPointsPerGame ?? (games ? (fantasyPoints ?? 0) / games : 0)
  };
}

function normalizePosition(value: string): Position | undefined {
  const upper = value.toUpperCase();
  if (upper === "DEF" || upper === "D/ST") return "DST";
  return POSITIONS.find((position) => position === upper);
}

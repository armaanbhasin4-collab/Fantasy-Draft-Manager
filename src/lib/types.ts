export const POSITIONS = ["QB", "RB", "WR", "TE", "K", "DST"] as const;
export type Position = (typeof POSITIONS)[number];

export const FLEX_POSITIONS: Position[] = ["RB", "WR", "TE"];

export type ScoringFormat = "standard" | "half-ppr" | "ppr";
export type ConnectionState = "connected" | "disconnected" | "unavailable" | "stale";

export interface LeagueSettings {
  teamCount: number;
  scoringFormat: ScoringFormat;
  qb: number;
  rb: number;
  wr: number;
  te: number;
  flex: number;
  superflex: number;
  k: number;
  dst: number;
  bench: number;
  passingTd: number;
  interception: number;
  reception: number;
  positionMaximums: Record<Position, number>;
}

export interface ProjectionStats {
  passAttempts?: number;
  passYards?: number;
  passTds?: number;
  interceptions?: number;
  carries?: number;
  rushYards?: number;
  rushTds?: number;
  targets?: number;
  receptions?: number;
  receivingYards?: number;
  receivingTds?: number;
}

export interface HistoricalStats extends ProjectionStats {
  season: number;
  games: number;
  fantasyPoints: number;
  fantasyPointsPerGame: number;
  consistency?: number;
}

export interface Player {
  id: string;
  name: string;
  team: string;
  position: Position;
  bye?: number;
  projectedPoints: number;
  projectedStats?: ProjectionStats;
  ecr?: number;
  adp?: number;
  espnAdp?: number;
  pfnRank?: number;
  pfnProjectedPpg?: number;
  pfnPositionRank?: number;
  fantasyProsRank?: number;
  sportingNewsRank?: number;
  consensusRank?: number;
  consensusScore?: number;
  consensusRankMean?: number;
  consensusRankMedian?: number;
  consensusRankStddev?: number;
  consensusRankRange?: number;
  consensusConfidence?: number;
  consensusTier?: number;
  sourceCountConsensus?: number;
  historical2024?: HistoricalStats;
  historical?: HistoricalStats;
  weightedRecentPpg?: number;
  projectionVsRecentPpgPct?: number;
  historyCoverage?: number;
  status?: string;
  injury?: string;
  positionalRank?: number;
  tier?: number;
  sourceNotes?: string[];
  updatedAt?: string;
}

export interface DraftPick {
  overall: number;
  round: number;
  pickInRound: number;
  teamSlot: number;
  playerId: string;
  source: "manual" | "espn";
  pickedAt: string;
}

export interface DraftState {
  userSlot?: number;
  settings: LeagueSettings;
  picks: DraftPick[];
  wishlistIds: string[];
  manualMode: boolean;
  espnConnected: boolean;
  dataLastRefreshed?: string;
}

export interface TeamRoster {
  teamSlot: number;
  isUser: boolean;
  picks: DraftPick[];
  players: Player[];
  counts: Record<Position, number>;
}

export interface DataSourceStatus {
  name: string;
  state: ConnectionState;
  lastUpdated?: string;
  detail?: string;
}

export interface DataRefreshResult {
  players: Player[];
  statuses: DataSourceStatus[];
  refreshedAt: string;
  warnings: string[];
  usedCache: boolean;
}

export interface ScoreBreakdown {
  vor: number;
  projection: number;
  ecr: number;
  adpValue: number;
  scarcity: number;
  rosterFit: number;
  waitRisk: number;
  opponentDemand: number;
  runSignal: number;
}

export interface Recommendation {
  player: Player;
  draftScore: number;
  fitScore: number;
  chanceAvailableNextPick: number;
  takenBeforeNextPick: number;
  expectedAlternatives: Player[];
  reasons: string[];
  breakdown: ScoreBreakdown;
  projectedPpg: number;
  replacementPpg: number;
  vor: number;
  draftValue: number;
  scarcityScore: number;
  scarcityLabel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  depthIndex: number;
  costOfWaitingPpg?: number;
  riskScore: number;
  upsideScore: number;
  projectionConfidence: number;
  trend: PlayerTrend;
  durabilityScore?: number;
}

export type PlayerTrend = "STRONG RISE" | "RISING" | "STABLE" | "DECLINING" | "STRONG DECLINE" | "INSUFFICIENT HISTORY";

export interface PlayerSimulationForecast {
  playerId: string;
  averagePick?: number;
  medianPick?: number;
  percentile25Pick?: number;
  percentile75Pick?: number;
  earliestPick?: number;
  latestPick?: number;
  mostCommonRound?: number;
  takenBeforeNextPick: number;
  availableNextPick: number;
  availabilityByFuturePick: Record<number, number>;
}

export interface PositionForecast {
  expectedBeforeNextPick: number;
  probabilityThreePlusBeforeNextPick: number;
}

export interface TierSurvivalForecast {
  position: Position;
  tier: number;
  probabilityAtLeastOneSurvives: number;
  probabilityTierGone: number;
  label: "LIKELY SAFE" | "AT RISK" | "LIKELY GONE";
}

export interface ExpectedBestPositionOption {
  position: Position;
  playerId?: string;
  projectedPpg?: number;
  vor?: number;
  consensusRank?: number;
}

export interface SimulationResult {
  iterations: number;
  generatedAt: string;
  nextPick?: number;
  futureUserPicks: number[];
  seed: number;
  availabilityByPlayerId: Record<string, number>;
  positionAvailability: Partial<Record<Position, number>>;
  playerForecasts: Record<string, PlayerSimulationForecast>;
  likelyGoneBeforeNextPick: Array<{ playerId: string; probability: number }>;
  likelyMakeItBack: Array<{ playerId: string; probability: number }>;
  positionForecasts: Record<Position, PositionForecast>;
  tierSurvival: TierSurvivalForecast[];
  expectedBestAtNextPick: Partial<Record<Position, ExpectedBestPositionOption>>;
  notes: string[];
}

export interface PositionRunSignal {
  position: Position;
  label: string;
  severity: number;
  actualShare: number;
  expectedShare: number;
  recommendation: "react" | "exploit";
}

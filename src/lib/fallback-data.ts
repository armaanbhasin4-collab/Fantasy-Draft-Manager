import type { Player, Position, ProjectionStats } from "./types";

type PlayerSpec = readonly [name: string, position: Position, team: string];

const QB: PlayerSpec[] = [
  ["Josh Allen", "QB", "BUF"],
  ["Lamar Jackson", "QB", "BAL"],
  ["Jalen Hurts", "QB", "PHI"],
  ["Patrick Mahomes", "QB", "KC"],
  ["Joe Burrow", "QB", "CIN"],
  ["Jayden Daniels", "QB", "WAS"],
  ["C.J. Stroud", "QB", "HOU"],
  ["Anthony Richardson", "QB", "IND"],
  ["Kyler Murray", "QB", "ARI"],
  ["Dak Prescott", "QB", "DAL"],
  ["Justin Herbert", "QB", "LAC"],
  ["Jordan Love", "QB", "GB"],
  ["Brock Purdy", "QB", "SF"],
  ["Caleb Williams", "QB", "CHI"],
  ["Tua Tagovailoa", "QB", "MIA"],
  ["Bo Nix", "QB", "DEN"],
  ["Drake Maye", "QB", "NE"],
  ["Trevor Lawrence", "QB", "JAX"],
  ["Jared Goff", "QB", "DET"],
  ["Matthew Stafford", "QB", "LAR"],
  ["Baker Mayfield", "QB", "TB"],
  ["Geno Smith", "QB", "SEA"],
  ["Kirk Cousins", "QB", "ATL"],
  ["Aaron Rodgers", "QB", "NYJ"],
  ["Russell Wilson", "QB", "PIT"],
  ["Derek Carr", "QB", "NO"],
  ["Will Levis", "QB", "TEN"],
  ["Bryce Young", "QB", "CAR"],
  ["Daniel Jones", "QB", "NYG"],
  ["Sam Darnold", "QB", "MIN"],
  ["J.J. McCarthy", "QB", "MIN"],
  ["Michael Penix Jr.", "QB", "ATL"],
  ["Deshaun Watson", "QB", "CLE"],
  ["Gardner Minshew", "QB", "LV"]
];

const RB: PlayerSpec[] = [
  ["Bijan Robinson", "RB", "ATL"],
  ["Jahmyr Gibbs", "RB", "DET"],
  ["Saquon Barkley", "RB", "PHI"],
  ["Christian McCaffrey", "RB", "SF"],
  ["Breece Hall", "RB", "NYJ"],
  ["Jonathan Taylor", "RB", "IND"],
  ["De'Von Achane", "RB", "MIA"],
  ["Derrick Henry", "RB", "BAL"],
  ["Kyren Williams", "RB", "LAR"],
  ["Josh Jacobs", "RB", "GB"],
  ["James Cook", "RB", "BUF"],
  ["Isiah Pacheco", "RB", "KC"],
  ["Kenneth Walker III", "RB", "SEA"],
  ["Travis Etienne Jr.", "RB", "JAX"],
  ["Joe Mixon", "RB", "HOU"],
  ["Rachaad White", "RB", "TB"],
  ["Alvin Kamara", "RB", "NO"],
  ["Aaron Jones", "RB", "MIN"],
  ["David Montgomery", "RB", "DET"],
  ["Najee Harris", "RB", "PIT"],
  ["Jaylen Warren", "RB", "PIT"],
  ["James Conner", "RB", "ARI"],
  ["Tony Pollard", "RB", "TEN"],
  ["D'Andre Swift", "RB", "CHI"],
  ["Brian Robinson Jr.", "RB", "WAS"],
  ["Zamir White", "RB", "LV"],
  ["Rhamondre Stevenson", "RB", "NE"],
  ["Javonte Williams", "RB", "DEN"],
  ["Tyjae Spears", "RB", "TEN"],
  ["Raheem Mostert", "RB", "MIA"],
  ["Nick Chubb", "RB", "CLE"],
  ["Chuba Hubbard", "RB", "CAR"],
  ["Austin Ekeler", "RB", "WAS"],
  ["Gus Edwards", "RB", "LAC"],
  ["Zack Moss", "RB", "CIN"],
  ["Chase Brown", "RB", "CIN"],
  ["Jerome Ford", "RB", "CLE"],
  ["Devin Singletary", "RB", "NYG"],
  ["Jonathon Brooks", "RB", "CAR"],
  ["Blake Corum", "RB", "LAR"],
  ["Kendre Miller", "RB", "NO"],
  ["Trey Benson", "RB", "ARI"],
  ["MarShawn Lloyd", "RB", "GB"],
  ["Braelon Allen", "RB", "NYJ"],
  ["Ray Davis", "RB", "BUF"],
  ["Jaylen Wright", "RB", "MIA"],
  ["Ty Chandler", "RB", "MIN"],
  ["Tyler Allgeier", "RB", "ATL"],
  ["Tank Bigsby", "RB", "JAX"],
  ["Roschon Johnson", "RB", "CHI"],
  ["Jaleel McLaughlin", "RB", "DEN"],
  ["Antonio Gibson", "RB", "NE"],
  ["Alexander Mattison", "RB", "LV"],
  ["Ezekiel Elliott", "RB", "DAL"],
  ["Khalil Herbert", "RB", "CHI"],
  ["Miles Sanders", "RB", "CAR"],
  ["Justice Hill", "RB", "BAL"],
  ["Rico Dowdle", "RB", "DAL"],
  ["Kenneth Gainwell", "RB", "PHI"],
  ["D'Onta Foreman", "RB", "CLE"],
  ["Samaje Perine", "RB", "DEN"],
  ["Elijah Mitchell", "RB", "SF"],
  ["Keaton Mitchell", "RB", "BAL"],
  ["AJ Dillon", "RB", "GB"],
  ["Bucky Irving", "RB", "TB"],
  ["Isaac Guerendo", "RB", "SF"],
  ["Dameon Pierce", "RB", "HOU"],
  ["Cam Akers", "RB", "MIN"],
  ["Kimani Vidal", "RB", "LAC"],
  ["Audric Estime", "RB", "DEN"],
  ["Eric Gray", "RB", "NYG"],
  ["Jamaal Williams", "RB", "NO"]
];

const WR: PlayerSpec[] = [
  ["Ja'Marr Chase", "WR", "CIN"],
  ["Justin Jefferson", "WR", "MIN"],
  ["CeeDee Lamb", "WR", "DAL"],
  ["Amon-Ra St. Brown", "WR", "DET"],
  ["Tyreek Hill", "WR", "MIA"],
  ["Malik Nabers", "WR", "NYG"],
  ["Puka Nacua", "WR", "LAR"],
  ["A.J. Brown", "WR", "PHI"],
  ["Marvin Harrison Jr.", "WR", "ARI"],
  ["Garrett Wilson", "WR", "NYJ"],
  ["Nico Collins", "WR", "HOU"],
  ["Drake London", "WR", "ATL"],
  ["Chris Olave", "WR", "NO"],
  ["Mike Evans", "WR", "TB"],
  ["Deebo Samuel", "WR", "SF"],
  ["Brandon Aiyuk", "WR", "SF"],
  ["Davante Adams", "WR", "LV"],
  ["DJ Moore", "WR", "CHI"],
  ["Jaylen Waddle", "WR", "MIA"],
  ["DeVonta Smith", "WR", "PHI"],
  ["DK Metcalf", "WR", "SEA"],
  ["Tee Higgins", "WR", "CIN"],
  ["Stefon Diggs", "WR", "HOU"],
  ["Cooper Kupp", "WR", "LAR"],
  ["Zay Flowers", "WR", "BAL"],
  ["Tank Dell", "WR", "HOU"],
  ["Michael Pittman Jr.", "WR", "IND"],
  ["George Pickens", "WR", "PIT"],
  ["Calvin Ridley", "WR", "TEN"],
  ["Terry McLaurin", "WR", "WAS"],
  ["Christian Kirk", "WR", "JAX"],
  ["Amari Cooper", "WR", "CLE"],
  ["Keenan Allen", "WR", "CHI"],
  ["Xavier Worthy", "WR", "KC"],
  ["Rashee Rice", "WR", "KC"],
  ["Rome Odunze", "WR", "CHI"],
  ["Brian Thomas Jr.", "WR", "JAX"],
  ["Ladd McConkey", "WR", "LAC"],
  ["Jaxon Smith-Njigba", "WR", "SEA"],
  ["Jordan Addison", "WR", "MIN"],
  ["Courtland Sutton", "WR", "DEN"],
  ["Chris Godwin", "WR", "TB"],
  ["Jayden Reed", "WR", "GB"],
  ["Christian Watson", "WR", "GB"],
  ["Jameson Williams", "WR", "DET"],
  ["Diontae Johnson", "WR", "CAR"],
  ["Hollywood Brown", "WR", "KC"],
  ["Rashid Shaheed", "WR", "NO"],
  ["DeAndre Hopkins", "WR", "TEN"],
  ["Jakobi Meyers", "WR", "LV"],
  ["Khalil Shakir", "WR", "BUF"],
  ["Keon Coleman", "WR", "BUF"],
  ["Curtis Samuel", "WR", "BUF"],
  ["Mike Williams", "WR", "NYJ"],
  ["Jerry Jeudy", "WR", "CLE"],
  ["Joshua Palmer", "WR", "LAC"],
  ["Brandin Cooks", "WR", "DAL"],
  ["Gabe Davis", "WR", "JAX"],
  ["Adonai Mitchell", "WR", "IND"],
  ["Josh Downs", "WR", "IND"],
  ["Ricky Pearsall", "WR", "SF"],
  ["Jahan Dotson", "WR", "WAS"],
  ["Dontayvion Wicks", "WR", "GB"],
  ["Romeo Doubs", "WR", "GB"],
  ["Ja'Lynn Polk", "WR", "NE"],
  ["Demario Douglas", "WR", "NE"],
  ["Tyler Lockett", "WR", "SEA"],
  ["Adam Thielen", "WR", "CAR"],
  ["Wan'Dale Robinson", "WR", "NYG"],
  ["Darnell Mooney", "WR", "ATL"],
  ["Michael Wilson", "WR", "ARI"],
  ["Quentin Johnston", "WR", "LAC"],
  ["Marquise Brown", "WR", "KC"],
  ["Rashod Bateman", "WR", "BAL"],
  ["Elijah Moore", "WR", "CLE"],
  ["Troy Franklin", "WR", "DEN"],
  ["Jalin Hyatt", "WR", "NYG"],
  ["Alec Pierce", "WR", "IND"],
  ["Jonathan Mingo", "WR", "CAR"],
  ["Treylon Burks", "WR", "TEN"],
  ["Marvin Mims Jr.", "WR", "DEN"],
  ["Malachi Corley", "WR", "NYJ"],
  ["Luke McCaffrey", "WR", "WAS"],
  ["Jalen McMillan", "WR", "TB"],
  ["Roman Wilson", "WR", "PIT"],
  ["Jermaine Burton", "WR", "CIN"],
  ["Jalen Tolbert", "WR", "DAL"],
  ["A.T. Perry", "WR", "NO"],
  ["Noah Brown", "WR", "HOU"],
  ["Michael Thomas", "WR", "NO"]
];

const TE: PlayerSpec[] = [
  ["Brock Bowers", "TE", "LV"],
  ["Sam LaPorta", "TE", "DET"],
  ["Trey McBride", "TE", "ARI"],
  ["Travis Kelce", "TE", "KC"],
  ["Mark Andrews", "TE", "BAL"],
  ["George Kittle", "TE", "SF"],
  ["T.J. Hockenson", "TE", "MIN"],
  ["Dalton Kincaid", "TE", "BUF"],
  ["Evan Engram", "TE", "JAX"],
  ["Kyle Pitts", "TE", "ATL"],
  ["Jake Ferguson", "TE", "DAL"],
  ["David Njoku", "TE", "CLE"],
  ["Dallas Goedert", "TE", "PHI"],
  ["Pat Freiermuth", "TE", "PIT"],
  ["Cole Kmet", "TE", "CHI"],
  ["Dalton Schultz", "TE", "HOU"],
  ["Luke Musgrave", "TE", "GB"],
  ["Isaiah Likely", "TE", "BAL"],
  ["Hunter Henry", "TE", "NE"],
  ["Tyler Conklin", "TE", "NYJ"],
  ["Noah Fant", "TE", "SEA"],
  ["Cade Otton", "TE", "TB"],
  ["Taysom Hill", "TE", "NO"],
  ["Mike Gesicki", "TE", "CIN"],
  ["Chigoziem Okonkwo", "TE", "TEN"],
  ["Greg Dulcich", "TE", "DEN"],
  ["Juwan Johnson", "TE", "NO"],
  ["Ben Sinnott", "TE", "WAS"],
  ["Ja'Tavion Sanders", "TE", "CAR"],
  ["Theo Johnson", "TE", "NYG"],
  ["Zach Ertz", "TE", "WAS"],
  ["Jonnu Smith", "TE", "MIA"],
  ["Will Dissly", "TE", "LAC"],
  ["Michael Mayer", "TE", "LV"]
];

const K: PlayerSpec[] = [
  ["Justin Tucker", "K", "BAL"],
  ["Brandon Aubrey", "K", "DAL"],
  ["Harrison Butker", "K", "KC"],
  ["Jake Elliott", "K", "PHI"],
  ["Cameron Dicker", "K", "LAC"],
  ["Ka'imi Fairbairn", "K", "HOU"],
  ["Younghoe Koo", "K", "ATL"],
  ["Jake Moody", "K", "SF"],
  ["Tyler Bass", "K", "BUF"],
  ["Evan McPherson", "K", "CIN"],
  ["Jason Sanders", "K", "MIA"],
  ["Matt Gay", "K", "IND"],
  ["Chase McLaughlin", "K", "TB"],
  ["Cairo Santos", "K", "CHI"],
  ["Daniel Carlson", "K", "LV"],
  ["Greg Zuerlein", "K", "NYJ"]
];

const DST: PlayerSpec[] = [
  ["San Francisco 49ers", "DST", "SF"],
  ["Baltimore Ravens", "DST", "BAL"],
  ["Dallas Cowboys", "DST", "DAL"],
  ["New York Jets", "DST", "NYJ"],
  ["Cleveland Browns", "DST", "CLE"],
  ["Pittsburgh Steelers", "DST", "PIT"],
  ["Buffalo Bills", "DST", "BUF"],
  ["Kansas City Chiefs", "DST", "KC"],
  ["Philadelphia Eagles", "DST", "PHI"],
  ["Miami Dolphins", "DST", "MIA"],
  ["Detroit Lions", "DST", "DET"],
  ["Houston Texans", "DST", "HOU"],
  ["Green Bay Packers", "DST", "GB"],
  ["New Orleans Saints", "DST", "NO"],
  ["Cincinnati Bengals", "DST", "CIN"],
  ["Denver Broncos", "DST", "DEN"]
];

const ALL_SPECS = [...QB, ...RB, ...WR, ...TE, ...K, ...DST];

export const fallbackPlayers: Player[] = buildFallbackPlayers();

function buildFallbackPlayers(): Player[] {
  const positionRanks = new Map<Position, number>();
  const players = ALL_SPECS.map(([name, position, team]) => {
    const rank = (positionRanks.get(position) ?? 0) + 1;
    positionRanks.set(position, rank);
    const projectedStats = makeProjectionStats(position, rank);
    const projectedPoints = calculatePprProjection(position, rank, projectedStats);
    const projectedPpg = round(projectedPoints / 17);
    const adp = estimateAdp(position, rank);
    const sourceJitter = (rank % 5) - 2;
    const games2025 = rank <= 10 ? 16 : rank <= 30 ? 15 : 14;
    const points2025 = Math.max(30, projectedPoints * (0.92 + (rank % 6) * 0.015));
    const games2024 = rank <= 8 ? 16 : rank <= 26 ? 15 : 13;
    const points2024 = Math.max(25, projectedPoints * (0.86 + (rank % 7) * 0.018));
    const ppg2024 = points2024 / games2024;
    const ppg2025 = points2025 / games2025;

    return {
      id: `${position.toLowerCase()}-${slugify(name)}`,
      name,
      team,
      position,
      bye: ((rank * 2 + team.charCodeAt(0)) % 14) + 5,
      projectedPoints,
      projectedStats,
      ecr: adp,
      adp,
      espnAdp: adp + (rank % 5) - 2,
      pfnRank: adp + sourceJitter,
      pfnProjectedPpg: projectedPpg,
      pfnPositionRank: rank,
      fantasyProsRank: adp - sourceJitter,
      sportingNewsRank: adp + (rank % 3) - 1,
      consensusRank: adp,
      consensusScore: Math.max(1, round(100 - adp * 0.38)),
      consensusRankMean: adp,
      consensusRankMedian: adp + (rank % 2 ? 0.5 : -0.5),
      consensusRankStddev: Math.max(1.2, Math.min(18, rank * 0.14 + Math.abs(sourceJitter))),
      consensusRankRange: Math.max(2, Math.abs(sourceJitter) * 2 + (rank % 4)),
      consensusConfidence: Math.max(38, Math.min(94, 92 - rank * 0.42)),
      consensusTier: tierFor(position, rank),
      sourceCountConsensus: 3,
      historical2024: {
        season: 2024,
        games: games2024,
        fantasyPoints: points2024,
        fantasyPointsPerGame: ppg2024,
        consistency: Math.max(0.3, 0.83 - rank * 0.006),
        ...projectedStats
      },
      historical: {
        season: 2025,
        games: games2025,
        fantasyPoints: points2025,
        fantasyPointsPerGame: Math.max(2, ppg2025),
        consistency: Math.max(0.35, 0.88 - rank * 0.006),
        ...projectedStats
      },
      weightedRecentPpg: round(ppg2025 * 0.65 + ppg2024 * 0.35),
      projectionVsRecentPpgPct: ppg2025 > 0 ? round((projectedPpg - (ppg2025 * 0.65 + ppg2024 * 0.35)) / (ppg2025 * 0.65 + ppg2024 * 0.35)) : undefined,
      historyCoverage: 100,
      status: "Healthy",
      positionalRank: rank,
      tier: tierFor(position, rank),
      sourceNotes: ["Local fallback board", "Replace or enrich with FantasyPros/API/CSV data before draft day"],
      updatedAt: "2026-08-26T00:00:00.000Z"
    } satisfies Player;
  });

  return players.sort((a, b) => (a.adp ?? 999) - (b.adp ?? 999)).map((player, index) => ({
    ...player,
    ecr: player.ecr ?? index + 1
  }));
}

function makeProjectionStats(position: Position, rank: number): ProjectionStats {
  if (position === "QB") {
    return {
      passAttempts: Math.max(410, 620 - rank * 5),
      passYards: Math.max(2900, 4850 - rank * 55),
      passTds: Math.max(15, 40 - rank * 0.55),
      interceptions: Math.min(17, 6 + rank * 0.2),
      carries: Math.max(20, 125 - rank * 2),
      rushYards: Math.max(70, 800 - rank * 20),
      rushTds: Math.max(1, 8 - rank * 0.12)
    };
  }

  if (position === "RB") {
    return {
      carries: Math.max(40, 285 - rank * 4.3),
      rushYards: Math.max(150, 1420 - rank * 22),
      rushTds: Math.max(1, 14 - rank * 0.18),
      targets: Math.max(8, 92 - rank * 1.1),
      receptions: Math.max(5, 72 - rank * 0.9),
      receivingYards: Math.max(40, 620 - rank * 8),
      receivingTds: Math.max(0, 5 - rank * 0.07)
    };
  }

  if (position === "WR") {
    return {
      targets: Math.max(25, 178 - rank * 1.6),
      receptions: Math.max(15, 118 - rank * 1.05),
      receivingYards: Math.max(180, 1620 - rank * 12),
      receivingTds: Math.max(1, 13 - rank * 0.1),
      carries: rank <= 15 ? 10 : 2,
      rushYards: rank <= 15 ? 65 : 10
    };
  }

  if (position === "TE") {
    return {
      targets: Math.max(24, 132 - rank * 2),
      receptions: Math.max(16, 92 - rank * 1.4),
      receivingYards: Math.max(180, 1080 - rank * 18),
      receivingTds: Math.max(1, 9 - rank * 0.13)
    };
  }

  return {};
}

function calculatePprProjection(position: Position, rank: number, stats: ProjectionStats): number {
  if (position === "QB") {
    return round(
      (stats.passYards ?? 0) / 25 +
        (stats.passTds ?? 0) * 4 -
        (stats.interceptions ?? 0) * 2 +
        (stats.rushYards ?? 0) / 10 +
        (stats.rushTds ?? 0) * 6
    );
  }

  if (position === "RB" || position === "WR" || position === "TE") {
    return round(
      (stats.rushYards ?? 0) / 10 +
        (stats.rushTds ?? 0) * 6 +
        (stats.receptions ?? 0) +
        (stats.receivingYards ?? 0) / 10 +
        (stats.receivingTds ?? 0) * 6
    );
  }

  if (position === "K") return round(Math.max(95, 166 - rank * 2.1));
  return round(Math.max(90, 158 - rank * 2.4));
}

function estimateAdp(position: Position, rank: number): number {
  if (position === "RB") return round(Math.max(1, rank * 3 - 1 + Math.min(rank, 10) * 0.35));
  if (position === "WR") return round(Math.max(1, rank * 2.7 + Math.min(rank, 8) * 0.4));
  if (position === "QB") return round(rank <= 6 ? 18 + rank * 5.2 : 52 + rank * 5.8);
  if (position === "TE") return round(rank <= 5 ? 22 + rank * 6 : 58 + rank * 5.2);
  if (position === "DST") return round(142 + rank * 3.2);
  return round(150 + rank * 2.8);
}

function tierFor(position: Position, rank: number): number {
  if (position === "QB") return rank <= 3 ? 1 : rank <= 7 ? 2 : rank <= 13 ? 3 : rank <= 22 ? 4 : 5;
  if (position === "RB") return rank <= 4 ? 1 : rank <= 12 ? 2 : rank <= 24 ? 3 : rank <= 42 ? 4 : 5;
  if (position === "WR") return rank <= 5 ? 1 : rank <= 14 ? 2 : rank <= 30 ? 3 : rank <= 55 ? 4 : 5;
  if (position === "TE") return rank <= 3 ? 1 : rank <= 8 ? 2 : rank <= 15 ? 3 : rank <= 24 ? 4 : 5;
  return rank <= 4 ? 1 : rank <= 10 ? 2 : 3;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

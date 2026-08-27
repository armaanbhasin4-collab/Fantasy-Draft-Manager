import type { Player } from "./types";

export function searchPlayers(players: Player[], query: string, limit = 12): Player[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return players
      .slice()
      .sort((a, b) => (a.adp ?? a.ecr ?? 999) - (b.adp ?? b.ecr ?? 999))
      .slice(0, limit);
  }

  return players
    .map((player) => ({ player, score: fuzzyScore(player, trimmed) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (a.player.adp ?? 999) - (b.player.adp ?? 999))
    .slice(0, limit)
    .map((entry) => entry.player);
}

function fuzzyScore(player: Player, query: string): number {
  const haystacks = [
    player.name.toLowerCase(),
    player.team.toLowerCase(),
    player.position.toLowerCase(),
    `${player.name} ${player.team} ${player.position}`.toLowerCase()
  ];

  let best = 0;
  for (const haystack of haystacks) {
    if (haystack === query) best = Math.max(best, 200);
    if (haystack.startsWith(query)) best = Math.max(best, 140 - haystack.length * 0.1);
    if (haystack.includes(query)) best = Math.max(best, 100 - haystack.indexOf(query));
    best = Math.max(best, subsequenceScore(haystack, query));
  }

  return best;
}

function subsequenceScore(haystack: string, query: string): number {
  let lastIndex = -1;
  let score = 0;

  for (const char of query) {
    const index = haystack.indexOf(char, lastIndex + 1);
    if (index === -1) return 0;
    score += index === lastIndex + 1 ? 11 : 5;
    lastIndex = index;
  }

  return Math.max(0, score - haystack.length * 0.2);
}

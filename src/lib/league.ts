export const LIVE_TEAM_COUNT = 14;
export const LIVE_ROUNDS = 16;
export const LIVE_TOTAL_PICKS = LIVE_TEAM_COUNT * LIVE_ROUNDS;
export const USER_SLOT = 4;
export const USER_TEAM_NAME = "Olave garden";

export const FANTASY_TEAMS = [
  { slot: 1, teamName: "Reid's Rowdy Team", manager: "Reid Luffler" },
  { slot: 2, teamName: "Jt's Supreme Team", manager: "Jt Marshburn" },
  { slot: 3, teamName: "Pierce team", manager: "Pierce Rosenhaft" },
  { slot: 4, teamName: "Olave garden", manager: "Armaan Bhasin" },
  { slot: 5, teamName: "Bella's Best Team", manager: "Bella Zorzoli" },
  { slot: 6, teamName: "Team 10", manager: "" },
  { slot: 7, teamName: "Andrew's Astounding Team", manager: "Andrew Scott" },
  { slot: 8, teamName: "eden's Energetic Team", manager: "eden walker" },
  { slot: 9, teamName: "James's Scary Team", manager: "James Gibbs" },
  { slot: 10, teamName: "Tony's Top Team", manager: "Tony Tran" },
  { slot: 11, teamName: "Lawton's Loud Team", manager: "Lawton Smith" },
  { slot: 12, teamName: "Emma's Excellent Team", manager: "Emma Beck" },
  { slot: 13, teamName: "Tarun's Talented Team", manager: "Tarun S" },
  { slot: 14, teamName: "Chaston's Competitive Team", manager: "Chaston Atkins" }
] as const;

export function getFantasyTeamName(slot?: number): string {
  if (!slot) return "Draft Complete";
  return FANTASY_TEAMS.find((team) => team.slot === slot)?.teamName ?? `Team ${slot}`;
}

export function getFantasyTeamLabel(slot?: number): string {
  const team = FANTASY_TEAMS.find((entry) => entry.slot === slot);
  if (!team) return "Draft Complete";
  return team.manager ? `${team.teamName} — ${team.manager}` : team.teamName;
}

import type { DraftPick } from "@/src/lib/types";

export interface EspnSyncResult {
  connected: boolean;
  picks: DraftPick[];
  warning?: string;
}

export async function syncEspnDraft(fetcher: typeof fetch = fetch): Promise<EspnSyncResult> {
  const leagueId = process.env.ESPN_LEAGUE_ID;
  const swid = process.env.ESPN_SWID;
  const espnS2 = process.env.ESPN_S2;

  if (!leagueId || !swid || !espnS2) {
    return {
      connected: false,
      picks: [],
      warning: "ESPN league ID, SWID, and espn_s2 are not all configured."
    };
  }

  try {
    const season = 2026;
    const url = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${encodeURIComponent(
      leagueId
    )}?view=mDraftDetail&view=mSettings&view=mTeam`;
    const response = await fetcher(url, {
      headers: {
        Cookie: `SWID=${swid}; espn_s2=${espnS2}`
      },
      cache: "no-store"
    });

    if (!response.ok) {
      return {
        connected: false,
        picks: [],
        warning: `ESPN sync failed with status ${response.status}. Manual mode is still available.`
      };
    }

    const payload = (await response.json()) as Record<string, unknown>;
    return {
      connected: true,
      picks: extractDraftPicks(payload),
      warning: "ESPN connection succeeded, but player ID reconciliation may require manual confirmation."
    };
  } catch (error) {
    return {
      connected: false,
      picks: [],
      warning: redactEspnSecrets(error instanceof Error ? error.message : String(error))
    };
  }
}

function extractDraftPicks(payload: Record<string, unknown>): DraftPick[] {
  const draftDetail = payload.draftDetail;
  if (!draftDetail || typeof draftDetail !== "object") return [];
  const picks = (draftDetail as Record<string, unknown>).picks;
  if (!Array.isArray(picks)) return [];

  return picks.flatMap((pick) => {
    if (!pick || typeof pick !== "object") return [];
    const value = pick as Record<string, unknown>;
    const overall = Number(value.overallPickNumber ?? value.id);
    const round = Number(value.roundId);
    const pickInRound = Number(value.roundPickNumber);
    const teamSlot = Number(value.teamId ?? value.memberId ?? 0);
    const playerId = value.playerId ? `espn-${String(value.playerId)}` : undefined;
    if (!overall || !round || !pickInRound || !teamSlot || !playerId) return [];
    return [
      {
        overall,
        round,
        pickInRound,
        teamSlot,
        playerId,
        source: "espn" as const,
        pickedAt: new Date().toISOString()
      }
    ];
  });
}

export function redactEspnSecrets(message: string): string {
  const secrets = [process.env.ESPN_S2, process.env.ESPN_SWID].filter(Boolean) as string[];
  return secrets.reduce((current, secret) => current.replaceAll(secret, "[redacted]"), message);
}

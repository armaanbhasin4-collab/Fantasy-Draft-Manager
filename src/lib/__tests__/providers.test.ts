import { describe, expect, it, vi } from "vitest";
import { parseCsv } from "../server/providers/csv";
import { syncEspnDraft } from "../server/providers/espn";

describe("provider safety", () => {
  it("parses quoted CSV rows", () => {
    const rows = parseCsv('name,position,adp\n"Chase, JaMarr",WR,1.5\n');
    expect(rows[0].name).toBe("Chase, JaMarr");
    expect(rows[0].position).toBe("WR");
  });

  it("falls back safely when ESPN credentials are missing", async () => {
    const fetcher = vi.fn();
    const result = await syncEspnDraft(fetcher as unknown as typeof fetch);
    expect(result.connected).toBe(false);
    expect(result.picks).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

import { promises as fs } from "fs";
import path from "path";
import type { Position } from "@/src/lib/types";
import { POSITIONS } from "@/src/lib/types";
import { parseCsv, toNumber } from "./csv";

export interface AdpRow {
  name: string;
  position: Position;
  team?: string;
  adp: number;
  source: string;
}

export async function loadAdpImport(): Promise<{ rows: AdpRow[]; warning?: string }> {
  const file = path.join(process.cwd(), "data", "imports", "adp.csv");

  try {
    const csv = await fs.readFile(file, "utf8");
    const rows = parseCsv(csv).flatMap((row) => {
      const position = normalizePosition(row.position);
      const adp = toNumber(row.adp);
      if (!row.name || !position || adp === undefined) return [];
      return [
        {
          name: row.name,
          position,
          team: row.team,
          adp,
          source: row.source || "manual-csv"
        }
      ];
    });
    return { rows };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return { rows: [], warning: "No data/imports/adp.csv file has been imported." };
    }
    return { rows: [], warning: error instanceof Error ? error.message : String(error) };
  }
}

function normalizePosition(value: string): Position | undefined {
  const upper = value.toUpperCase();
  if (upper === "DEF") return "DST";
  return POSITIONS.find((position) => position === upper);
}

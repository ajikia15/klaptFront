// Laptop queries over libsql. Imports stay relative (.ts) / type-only so
// `node --experimental-strip-types src/server/laptops.check.ts` can run this file.
import { all, fromLaptop, one, run, toLaptop, type Param } from "./db.server.ts";
import type { LaptopT } from "@/interfaces/laptopT";

// [FilterOptions key, laptop column]. Columns are a fixed whitelist, safe to interpolate.
const FIELDS = [
  ["brands", "brand"],
  ["processorModels", "processorModel"],
  ["gpuModels", "gpuModel"],
  ["ramTypes", "ramType"],
  ["ram", "ram"],
  ["storageTypes", "storageType"],
  ["storageCapacity", "storageCapacity"],
  ["stockStatuses", "stockStatus"],
  ["screenSizes", "screenSize"],
  ["screenResolutions", "screenResolution"],
  ["processorBrands", "processorBrand"],
  ["gpuBrands", "gpuBrand"],
  ["graphicsTypes", "graphicsType"],
  ["backlightTypes", "backlightType"],
  ["refreshRates", "refreshRate"],
  ["vram", "vram"],
  ["years", "year"],
  ["models", "model"],
  ["tags", "tag"],
  ["conditions", "condition"],
  ["isCertifiedValues", "isCertified"],
] as const;

type Column = (typeof FIELDS)[number][1];
type Value = string | number | boolean;
export type LaptopFilters = {
  term?: string;
  minPrice?: number;
  maxPrice?: number;
} & { [K in Column]?: Value[] };

type Option<T = string> = { value: T; disabled: boolean };
export type FilterOptions = {
  [K in Exclude<(typeof FIELDS)[number][0], "isCertifiedValues">]: Option[];
} & {
  isCertifiedValues: Option<boolean>[];
  priceRange: { min: number; max: number };
};

const sqlValue = (v: Value) => (typeof v === "boolean" ? Number(v) : v);

export function buildWhere(f: LaptopFilters) {
  const where: string[] = [];
  const params: Param[] = [];
  if (f.term) {
    where.push("instr(lower(title), lower(?)) > 0");
    params.push(f.term);
  }
  if (f.minPrice !== undefined) {
    where.push("price >= ?");
    params.push(f.minPrice);
  }
  if (f.maxPrice !== undefined) {
    where.push("price <= ?");
    params.push(f.maxPrice);
  }
  for (const [, col] of FIELDS) {
    const vals = f[col];
    if (!vals?.length) continue;
    if (col === "tag") {
      // tag is a comma-joined list; every selected tag must be present (exact item match).
      for (const v of vals) {
        where.push("instr(',' || tag || ',', ?) > 0");
        params.push(`,${v},`);
      }
    } else {
      where.push(`"${col}" IN (${vals.map(() => "?").join(", ")})`);
      params.push(...vals.map(sqlValue));
    }
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

async function count(f: LaptopFilters) {
  const { sql, params } = buildWhere(f);
  return Number((await one(`SELECT COUNT(*) AS n FROM laptop ${sql}`, ...params))?.n);
}

export async function searchLaptops(f: LaptopFilters, page: number, limit: number) {
  const { sql, params } = buildWhere(f);
  const total = await count(f);
  const rows = await all(`SELECT * FROM laptop ${sql} ORDER BY id LIMIT ? OFFSET ?`, ...params, limit, (page - 1) * limit);
  const data = rows.map(toLaptop);
  return { data, total, page, limit, pageCount: Math.ceil(total / limit) };
}

async function distinct(col: Column): Promise<Value[]> {
  if (col === "tag") {
    const tags = new Set<string>();
    for (const r of await all("SELECT tag FROM laptop")) {
      for (const t of String(r.tag ?? "").split(",")) if (t.trim()) tags.add(t.trim());
    }
    return [...tags].sort();
  }
  if (col === "isCertified") {
    const has = async (v: number) => !!(await one("SELECT 1 FROM laptop WHERE isCertified = ? LIMIT 1", v));
    const [t, f] = [await has(1), await has(0)];
    return [t && true, f && false].filter((b): b is boolean => typeof b === "boolean");
  }
  return (await all(`SELECT DISTINCT "${col}" AS value FROM laptop WHERE "${col}" IS NOT NULL ORDER BY value`)).map((r) =>
    String(r.value),
  );
}

// Every distinct value per field; an unselected value is disabled when picking it
// (instead of the field's current selection) would return zero laptops.
// ponytail: one COUNT per option, fine for hundreds of options on local sqlite.
export async function getFilterOptions(f: LaptopFilters): Promise<FilterOptions> {
  const empty = !buildWhere(f).sql;
  const out: Record<string, unknown> = {};
  for (const [key, col] of FIELDS) {
    const selected = (f[col] ?? []).map(String);
    out[key] = await Promise.all(
      (await distinct(col)).map(async (value) => ({
        value,
        disabled: !empty && !selected.includes(String(value)) && (await count({ ...f, [col]: [value] })) === 0,
      })),
    );
  }
  const p = await one("SELECT MIN(price) AS min, MAX(price) AS max FROM laptop");
  out.priceRange = { min: Number(p?.min ?? 0), max: Number(p?.max ?? 0) };
  return out as FilterOptions;
}

export async function findLaptop(id: number): Promise<LaptopT | null> {
  const row = await one("SELECT * FROM laptop WHERE id = ?", id);
  return row ? toLaptop(row) : null;
}

export async function randomTitle() {
  const row = await one("SELECT title FROM laptop ORDER BY RANDOM() LIMIT 1");
  return row ? { title: String(row.title) } : null;
}

// Keys come from zod-validated objects (schema keys only), so interpolating them is safe.
const columns = (l: Partial<LaptopT>) => Object.entries(fromLaptop(l)).filter(([, v]) => v !== undefined);

export async function insertLaptop(l: Partial<LaptopT>) {
  const cols = columns(l);
  const { lastInsertRowid } = await run(
    `INSERT INTO laptop (${cols.map(([k]) => `"${k}"`).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    ...(cols.map(([, v]) => v) as Param[]),
  );
  return (await findLaptop(Number(lastInsertRowid)))!;
}

export async function updateLaptop(id: number, l: Partial<LaptopT>) {
  const cols = columns(l);
  if (cols.length) {
    await run(`UPDATE laptop SET ${cols.map(([k]) => `"${k}" = ?`).join(", ")} WHERE id = ?`, ...(cols.map(([, v]) => v) as Param[]), id);
  }
  return (await findLaptop(id))!;
}

export async function deleteLaptop(id: number) {
  // favorite.laptopId has no FK, so clear them by hand.
  await run("DELETE FROM favorite WHERE laptopId = ?", id);
  await run("DELETE FROM laptop WHERE id = ?", id);
}

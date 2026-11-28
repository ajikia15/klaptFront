import { createFileRoute } from "@tanstack/react-router";
import SearchPage from "@/pages/SearchPage";

const ARRAY_KEYS = [
  "brand", "gpuModel", "processorModel", "ramType", "ram", "storageType", "storageCapacity",
  "stockStatus", "screenSize", "screenResolution", "processorBrand", "gpuBrand", "graphicsType",
  "backlightType", "refreshRate", "vram", "year", "model", "shortDesc", "tags",
] as const;

export type SearchParams = { term?: string; minPrice?: string; maxPrice?: string } & {
  [K in (typeof ARRAY_KEYS)[number]]?: string[];
};

const str = (v: unknown) => (v === undefined || v === "" ? undefined : String(v));

export const Route = createFileRoute("/search")({
  component: SearchPage,
  validateSearch: (s: Record<string, unknown>): SearchParams => {
    const out: SearchParams = { term: str(s.term), minPrice: str(s.minPrice), maxPrice: str(s.maxPrice) };
    for (const k of ARRAY_KEYS) {
      const v = s[k];
      if (v !== undefined) out[k] = (Array.isArray(v) ? v : [v]).map(String);
    }
    return out;
  },
});

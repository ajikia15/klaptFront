import { queryOptions, useQuery } from "@tanstack/react-query";
import { Briefcase, Feather, Gamepad2, Laptop, Sparkles, Tag, type LucideIcon } from "lucide-react";
import { getLaptop, listLaptops, searchLaptops } from "@/server/laptops";
import type { LaptopT } from "@/interfaces/laptopT";

// ponytail: every listing in one request (limit 100); page it when the shop passes a hundred.
// Route loaders ensure these on the server, so pages render with their listings.
export const allQ = queryOptions({ queryKey: ["laptops", "all"], queryFn: () => listLaptops({ data: { page: 1, limit: 100 } }) });
export const useAllLaptops = () => useQuery({ ...allQ, select: (r) => r.data as LaptopT[] });
export const searchQ = (term?: string, tag?: string) =>
  queryOptions({
    queryKey: ["laptops", "search", term ?? "", tag ?? ""],
    queryFn: () => searchLaptops({ data: { term, tag: tag ? [tag] : undefined, page: 1, limit: 100 } }),
  });
// Same key as the chat's laptop lookups, so either fills the other's cache.
export const laptopQ = (id: number) => queryOptions({ queryKey: ["laptop", String(id)], queryFn: () => getLaptop({ data: { id } }) });

// Categories are the listings' own tags, in the order they're most used.
export const tagsOf = (ls: LaptopT[]) => {
  const n = new Map<string, number>();
  for (const l of ls) for (const t of l.tag ?? []) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)!);
};

const ICONS: Record<string, LucideIcon> = { gaming: Gamepad2, budget: Tag, portable: Feather, productivity: Briefcase, premium: Sparkles };
export const tagIcon = (t: string) => ICONS[t] ?? Laptop;

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./session.server";
import * as L from "./laptops.server";

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

// Filters arrive from URL search params: a single value may be a bare string.
// ponytail: string filters aren't enum-checked; they're SQL params, an unknown value just matches nothing.
const many = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess((v) => (v === undefined || Array.isArray(v) ? v : [v]), z.array(item).optional());
const strs = many(z.string());

const filters = z.object({
  term: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  brand: strs,
  model: strs,
  gpuBrand: strs,
  gpuModel: strs,
  processorBrand: strs,
  processorModel: strs,
  graphicsType: strs,
  backlightType: strs,
  refreshRate: strs,
  ram: strs,
  ramType: strs,
  vram: strs,
  storageType: strs,
  storageCapacity: strs,
  stockStatus: strs,
  screenSize: strs,
  screenResolution: strs,
  condition: strs,
  tag: strs,
  year: many(z.coerce.number().int()),
  isCertified: many(z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")])),
});

// Mirrors the old class-validator Create/UpdateLaptopDto.
const text = z.string().min(1);
const description = z
  .object({ ka: z.string().optional(), en: z.string().optional(), ru: z.string().optional() })
  .refine((d) => !!(d.ka || d.en || d.ru), "At least one language (ka, en, or ru) must be provided in the description.");
const laptop = z.object({
  title: text,
  price: z.number(),
  shortDesc: text,
  brand: text,
  model: text,
  graphicsType: z.enum(["Integrated", "Dedicated"]),
  // Optional in the DTO but NOT NULL in the table.
  gpuBrand: z.string().default(""),
  gpuModel: z.string().default(""),
  vram: z.string().default(""),
  backlightType: text,
  processorBrand: z.enum(["Intel", "AMD", "Apple"]),
  processorModel: text,
  cores: z.number(),
  threads: z.number(),
  ram: text,
  ramType: z.enum(["DDR3", "DDR4", "DDR5"]),
  storageType: z.enum(["HDD", "SSD", "HDD + SSD"]),
  storageCapacity: text,
  screenSize: text,
  screenResolution: text,
  refreshRate: text,
  year: z.number(),
  weight: z.string().default(""),
  description,
  images: z.array(z.string()),
  tag: z.array(z.string()).default([]),
  condition: z.enum(["new", "like-new", "used", "damaged"]),
  stockStatus: z.enum(["reserved", "sold", "in stock"]).default("in stock"),
  isCertified: z.boolean().optional(),
  testResults: z.string().default(""),
  competitorPrice: z.number().int().positive().nullable().default(null),
  competitorShop: z.string().default(""),
  onlyInGeorgia: z.boolean().default(false),
});
const id = z.object({ id: z.coerce.number().int().positive() });

export const listLaptops = createServerFn({ method: "GET" })
  .validator(z.object(paging))
  .handler(({ data }) => L.searchLaptops({}, data.page, data.limit));

export const searchLaptops = createServerFn({ method: "GET" })
  .validator(filters.extend(paging))
  .handler(({ data: { page, limit, ...f } }) => L.searchLaptops(f, page, limit));

export const getFilterOptions = createServerFn({ method: "GET" })
  .validator(filters)
  .handler(({ data }) => L.getFilterOptions(data));

export const getRandomLaptopTitle = createServerFn({ method: "GET" }).handler(() => L.randomTitle());

export const getLaptop = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => L.findLaptop(data.id));

// Only the admin posts listings; userId just records which admin did.
export const createLaptop = createServerFn({ method: "POST" })
  .validator(laptop)
  .handler(async ({ data }) => L.insertLaptop({ ...data, userId: (await requireAdmin()).id }));

export const updateLaptop = createServerFn({ method: "POST" })
  .validator(id.extend({ data: laptop.partial() }))
  .handler(async ({ data: { id, data } }) => {
    await requireAdmin();
    return L.updateLaptop(id, data);
  });

export const deleteLaptop = createServerFn({ method: "POST" })
  .validator(id)
  .handler(async ({ data }) => {
    await requireAdmin();
    await L.deleteLaptop(data.id);
    return { id: data.id };
  });

// Admin-only server functions for /admin/prices (logic in competitors.server.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./session.server";
import * as C from "./competitors.server";

export type { Offer, Specs, Status } from "./competitors.server";

export const listOffers = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return C.listOffers();
});

export const decideOffer = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive(), action: z.enum(["approve", "reject"]) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await C.decideOffer(data.id, data.action);
  });

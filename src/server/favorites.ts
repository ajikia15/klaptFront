import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { all, one, run, toLaptop } from "./db.server";
import { currentUser, requireAdmin, requireUser } from "./session.server";
import type { FavoriteT } from "@/interfaces/favoriteT";

const laptop = z.object({ laptopId: z.number().int().positive() });

// The full laptops, so FavoritesPage can render cards (the old API returned only ids).
export const listMyFavorites = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireUser();
  const rows = await all(`SELECT l.* FROM favorite f JOIN laptop l ON l.id = f.laptopId WHERE f.userId = ? ORDER BY f.id DESC`, me.id);
  return rows.map(toLaptop);
});

// Signed-out visitors just see an empty heart.
export const isFavorite = createServerFn({ method: "GET" })
  .validator(laptop)
  .handler(async ({ data }) => {
    const me = await currentUser();
    if (!me) return false;
    return !!(await one(`SELECT 1 FROM favorite WHERE userId = ? AND laptopId = ?`, me.id, data.laptopId));
  });

export const addFavorite = createServerFn({ method: "POST" })
  .validator(laptop)
  .handler(async ({ data }) => {
    const me = await requireUser();
    // Inserts only if the laptop exists; re-favoriting is a no-op.
    const { rowsAffected } = await run(`INSERT OR IGNORE INTO favorite (userId, laptopId) SELECT ?, id FROM laptop WHERE id = ?`, me.id, data.laptopId);
    if (!rowsAffected && !(await one(`SELECT 1 FROM laptop WHERE id = ?`, data.laptopId))) {
      throw new Error("laptop not found");
    }
    return true;
  });

export const removeFavorite = createServerFn({ method: "POST" })
  .validator(laptop)
  .handler(async ({ data }) => {
    const me = await requireUser();
    await run(`DELETE FROM favorite WHERE userId = ? AND laptopId = ?`, me.id, data.laptopId);
    return false;
  });

export const favoriteCount = createServerFn({ method: "GET" })
  .validator(laptop)
  .handler(async ({ data }) => {
    const row = await one(`SELECT count(*) AS c FROM favorite WHERE laptopId = ?`, data.laptopId);
    return Number(row?.c);
  });

export const listAllFavorites = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return (await all(`SELECT id, userId, laptopId FROM favorite ORDER BY id`)) as FavoriteT[];
});

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db, toLaptop } from "./db.server";
import { currentUser, requireAdmin, requireUser } from "./session.server";
import type { FavoriteT } from "@/interfaces/favoriteT";

const laptop = z.object({ laptopId: z.number().int().positive() });

// The full laptops, so FavoritesPage can render cards (the old API returned only ids).
export const listMyFavorites = createServerFn({ method: "GET" }).handler(() => {
  const me = requireUser();
  return db
    .prepare(`SELECT l.* FROM favorite f JOIN laptop l ON l.id = f.laptopId WHERE f.userId = ? ORDER BY f.id DESC`)
    .all(me.id)
    .map((r) => toLaptop(r as Record<string, any>));
});

// Signed-out visitors just see an empty heart.
export const isFavorite = createServerFn({ method: "GET" })
  .validator(laptop)
  .handler(({ data }) => {
    const me = currentUser();
    if (!me) return false;
    return !!db.prepare(`SELECT 1 FROM favorite WHERE userId = ? AND laptopId = ?`).get(me.id, data.laptopId);
  });

export const addFavorite = createServerFn({ method: "POST" })
  .validator(laptop)
  .handler(({ data }) => {
    const me = requireUser();
    // Inserts only if the laptop exists; re-favoriting is a no-op.
    const { changes } = db
      .prepare(`INSERT OR IGNORE INTO favorite (userId, laptopId) SELECT ?, id FROM laptop WHERE id = ?`)
      .run(me.id, data.laptopId);
    if (!changes && !db.prepare(`SELECT 1 FROM laptop WHERE id = ?`).get(data.laptopId)) {
      throw new Error("laptop not found");
    }
    return true;
  });

export const removeFavorite = createServerFn({ method: "POST" })
  .validator(laptop)
  .handler(({ data }) => {
    const me = requireUser();
    db.prepare(`DELETE FROM favorite WHERE userId = ? AND laptopId = ?`).run(me.id, data.laptopId);
    return false;
  });

export const favoriteCount = createServerFn({ method: "GET" })
  .validator(laptop)
  .handler(({ data }) => {
    const row = db.prepare(`SELECT count(*) AS c FROM favorite WHERE laptopId = ?`).get(data.laptopId) as { c: number };
    return Number(row.c);
  });

export const listAllFavorites = createServerFn({ method: "GET" }).handler(() => {
  requireAdmin();
  return db.prepare(`SELECT id, userId, laptopId FROM favorite ORDER BY id`).all() as FavoriteT[];
});

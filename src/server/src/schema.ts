import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  brand: text("brand").notNull().default(""),
  name: text("name").notNull(),
  category: text("category").notNull().default("其他"),
  shade: text("shade").notNull().default(""),
  shadeColor: text("shade_color").notNull().default("#b5654d"),
  status: text("status", { enum: ["unopened", "using", "finished", "expired", "idle"] })
    .notNull()
    .default("unopened"),
  quantity: integer("quantity").notNull().default(1),
  priceCents: integer("price_cents"),
  purchaseDate: text("purchase_date"),
  openedDate: text("opened_date"),
  expiryDate: text("expiry_date"),
  paoMonths: integer("pao_months"),
  location: text("location").notNull().default(""),
  rating: integer("rating").notNull().default(0),
  repurchase: text("repurchase", { enum: ["", "yes", "maybe", "no"] }).notNull().default(""),
  usageCount: integer("usage_count").notNull().default(0),
  lastUsedDate: text("last_used_date"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const motdEntries = sqliteTable("motd_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  title: text("title").notNull().default(""),
  occasion: text("occasion").notNull().default("日常"),
  rating: integer("rating").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const motdItems = sqliteTable("motd_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  motdId: integer("motd_id").notNull(),
  productId: integer("product_id").notNull(),
});

export const wishlist = sqliteTable("wishlist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  brand: text("brand").notNull().default(""),
  name: text("name").notNull(),
  category: text("category").notNull().default("其他"),
  shade: text("shade").notNull().default(""),
  shadeColor: text("shade_color").notNull().default("#b5654d"),
  priceCents: integer("price_cents"),
  priority: text("priority", { enum: ["high", "mid", "low"] }).notNull().default("mid"),
  reason: text("reason").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

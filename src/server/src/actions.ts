import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq, sql } from "drizzle-orm";
import * as schema from "./schema";

const statusEnum = z.enum(["unopened", "using", "finished", "expired", "idle"]);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");

const productInput = z.object({
  brand: z.string().trim().max(60).default(""),
  name: z.string().trim().min(1, "请填写产品名称").max(80),
  category: z.string().trim().min(1).max(20).default("其他"),
  shade: z.string().trim().max(60).default(""),
  shadeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#b5654d"),
  status: statusEnum.default("unopened"),
  quantity: z.number().int().min(1).max(99).default(1),
  price: z.number().min(0).max(1000000).nullable().default(null),
  purchaseDate: dateStr.nullable().default(null),
  openedDate: dateStr.nullable().default(null),
  expiryDate: dateStr.nullable().default(null),
  paoMonths: z.number().int().min(1).max(60).nullable().default(null),
  location: z.string().trim().max(60).default(""),
  rating: z.number().int().min(0).max(5).default(0),
  repurchase: z.enum(["", "yes", "maybe", "no"]).default(""),
  notes: z.string().trim().max(500).default(""),
});

const productOut = z.object({
  id: z.number(),
  brand: z.string(),
  name: z.string(),
  category: z.string(),
  shade: z.string(),
  shadeColor: z.string(),
  status: statusEnum,
  quantity: z.number(),
  price: z.number().nullable(),
  purchaseDate: z.string().nullable(),
  openedDate: z.string().nullable(),
  expiryDate: z.string().nullable(),
  paoMonths: z.number().nullable(),
  location: z.string(),
  rating: z.number(),
  repurchase: z.enum(["", "yes", "maybe", "no"]),
  usageCount: z.number(),
  lastUsedDate: z.string().nullable(),
  notes: z.string(),
});

type ProductRow = typeof schema.products.$inferSelect;
function toProduct(r: ProductRow): z.infer<typeof productOut> {
  return {
    id: r.id, brand: r.brand, name: r.name, category: r.category, shade: r.shade,
    shadeColor: r.shadeColor, status: r.status, quantity: r.quantity,
    price: r.priceCents == null ? null : r.priceCents / 100,
    purchaseDate: r.purchaseDate, openedDate: r.openedDate, expiryDate: r.expiryDate,
    paoMonths: r.paoMonths, location: r.location, rating: r.rating,
    repurchase: r.repurchase, usageCount: r.usageCount, lastUsedDate: r.lastUsedDate,
    notes: r.notes,
  };
}

function toValues(a: z.infer<typeof productInput>) {
  return {
    brand: a.brand, name: a.name, category: a.category, shade: a.shade,
    shadeColor: a.shadeColor, status: a.status, quantity: a.quantity,
    priceCents: a.price == null ? null : Math.round(a.price * 100),
    purchaseDate: a.purchaseDate, openedDate: a.openedDate, expiryDate: a.expiryDate,
    paoMonths: a.paoMonths, location: a.location, rating: a.rating,
    repurchase: a.repurchase, notes: a.notes, updatedAt: new Date(),
  };
}

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description: "读取梳妆台全部库存、MOTD 记录和心愿单。",
    request: z.object({}),
    response: z.object({
      products: z.array(productOut),
      motds: z.array(z.object({
        id: z.number(), date: z.string(), title: z.string(), occasion: z.string(),
        rating: z.number(), notes: z.string(), productIds: z.array(z.number()),
      })),
      wishlist: z.array(z.object({
        id: z.number(), brand: z.string(), name: z.string(), category: z.string(),
        shade: z.string(), shadeColor: z.string(), price: z.number().nullable(),
        priority: z.enum(["high", "mid", "low"]), reason: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [products, motds, items, wish] = await Promise.all([
        db.select().from(schema.products).orderBy(desc(schema.products.updatedAt)),
        db.select().from(schema.motdEntries).orderBy(desc(schema.motdEntries.date), desc(schema.motdEntries.id)),
        db.select().from(schema.motdItems).orderBy(asc(schema.motdItems.id)),
        db.select().from(schema.wishlist).orderBy(desc(schema.wishlist.id)),
      ]);
      return {
        products: products.map(toProduct),
        motds: motds.map((m) => ({
          id: m.id, date: m.date, title: m.title, occasion: m.occasion,
          rating: m.rating, notes: m.notes,
          productIds: items.filter((i) => i.motdId === m.id).map((i) => i.productId),
        })),
        wishlist: wish.map((w) => ({
          id: w.id, brand: w.brand, name: w.name, category: w.category, shade: w.shade,
          shadeColor: w.shadeColor, price: w.priceCents == null ? null : w.priceCents / 100,
          priority: w.priority, reason: w.reason,
        })),
      };
    },
  }),

  addProduct: defineAction({
    description: "把一件彩妆或护肤品加入梳妆台库存（含色号、开封与保质期信息）。",
    request: productInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.products).values(toValues(args)).returning();
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateProduct: defineAction({
    description: "修改一件库存产品的全部信息。",
    request: productInput.extend({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const { id, ...rest } = args;
      await db.update(schema.products).set(toValues(rest)).where(eq(schema.products.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteProduct: defineAction({
    description: "从库存中删除一件产品，并移除它在 MOTD 中的引用。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.motdItems).where(eq(schema.motdItems.productId, args.id)),
        db.delete(schema.products).where(eq(schema.products.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  quickStatus: defineAction({
    description: "快速改变产品状态：开封（记开封日）、用完、闲置或恢复使用中。",
    request: z.object({
      id: z.number().int().positive(),
      status: statusEnum,
      date: dateStr.nullable().default(null),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.products).where(eq(schema.products.id, args.id));
      if (!row) throw new Error("这件产品已经不在库存里了");
      await db.update(schema.products).set({
        status: args.status,
        openedDate: args.status === "using" && !row.openedDate ? args.date : row.openedDate,
        updatedAt: new Date(),
      }).where(eq(schema.products.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logUse: defineAction({
    description: "给一件产品记一次使用，更新使用次数和最近使用日期。",
    request: z.object({ id: z.number().int().positive(), date: dateStr }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.products).set({
        usageCount: sql`${schema.products.usageCount} + 1`,
        lastUsedDate: args.date,
        status: "using",
        updatedAt: new Date(),
      }).where(eq(schema.products.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  searchProducts: defineAction({
    description: "按品牌、产品名或色号搜索库存，买前查是否已有同款防重复购买。",
    request: z.object({ query: z.string().trim().min(1).max(80) }),
    response: z.object({ matches: z.array(productOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.products);
      const q = args.query.toLowerCase().replace(/\s+/g, "");
      const matches = rows.filter((r) =>
        `${r.brand}${r.name}${r.shade}${r.category}`.toLowerCase().replace(/\s+/g, "").includes(q),
      );
      return { matches: matches.map(toProduct) };
    },
  }),

  addMotd: defineAction({
    description: "记录一次今日妆容 MOTD，并给用到的产品各记一次使用。",
    request: z.object({
      date: dateStr,
      title: z.string().trim().max(60).default(""),
      occasion: z.string().trim().min(1).max(20).default("日常"),
      rating: z.number().int().min(0).max(5).default(0),
      notes: z.string().trim().max(500).default(""),
      productIds: z.array(z.number().int().positive()).max(30).default([]),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.motdEntries).values({
        date: args.date, title: args.title, occasion: args.occasion,
        rating: args.rating, notes: args.notes,
      }).returning();
      if (!row) throw new Error("保存失败，请重试");
      const uniqueIds = [...new Set(args.productIds)];
      for (const pid of uniqueIds) {
        await db.insert(schema.motdItems).values({ motdId: row.id, productId: pid });
        await db.update(schema.products).set({
          usageCount: sql`${schema.products.usageCount} + 1`,
          lastUsedDate: args.date,
          updatedAt: new Date(),
        }).where(eq(schema.products.id, pid));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteMotd: defineAction({
    description: "删除一条 MOTD 记录。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.motdItems).where(eq(schema.motdItems.motdId, args.id)),
        db.delete(schema.motdEntries).where(eq(schema.motdEntries.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addWishlist: defineAction({
    description: "把想买的产品加入心愿单，之后可查重复或一键入库。",
    request: z.object({
      brand: z.string().trim().max(60).default(""),
      name: z.string().trim().min(1, "请填写产品名称").max(80),
      category: z.string().trim().min(1).max(20).default("其他"),
      shade: z.string().trim().max(60).default(""),
      shadeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#b5654d"),
      price: z.number().min(0).max(1000000).nullable().default(null),
      priority: z.enum(["high", "mid", "low"]).default("mid"),
      reason: z.string().trim().max(300).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.wishlist).values({
        brand: args.brand, name: args.name, category: args.category, shade: args.shade,
        shadeColor: args.shadeColor,
        priceCents: args.price == null ? null : Math.round(args.price * 100),
        priority: args.priority, reason: args.reason,
      }).returning();
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteWishlist: defineAction({
    description: "从心愿单移除一件想买的产品。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.wishlist).where(eq(schema.wishlist.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  buyWishlist: defineAction({
    description: "把心愿单里的一件标记为已买入，转入梳妆台库存（未开封）。",
    request: z.object({ id: z.number().int().positive(), date: dateStr.nullable().default(null) }),
    response: z.object({ productId: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [w] = await db.select().from(schema.wishlist).where(eq(schema.wishlist.id, args.id));
      if (!w) throw new Error("这件心愿单产品已经不在了");
      const [row] = await db.insert(schema.products).values({
        brand: w.brand, name: w.name, category: w.category, shade: w.shade,
        shadeColor: w.shadeColor, status: "unopened", priceCents: w.priceCents,
        purchaseDate: args.date, notes: w.reason,
      }).returning();
      if (!row) throw new Error("入库失败，请重试");
      await db.delete(schema.wishlist).where(eq(schema.wishlist.id, args.id));
      ctx.invalidateQueries();
      return { productId: row.id };
    },
  }),
} satisfies ActionsModule;

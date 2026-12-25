import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Product = State["products"][number];
type Wish = State["wishlist"][number];
type Status = Product["status"];

const CATEGORIES = ["底妆", "遮瑕", "定妆", "眉妆", "眼妆", "睫毛", "腮红", "修容高光", "唇妆", "护肤", "防晒", "香氛", "美发", "工具", "其他"];
const OCCASIONS = ["日常", "通勤", "约会", "聚会", "拍照", "面试", "运动", "居家护肤", "其他"];
const PALETTE = ["#a31621", "#c0392b", "#d96c57", "#e5989b", "#f2c4ce", "#b5654d", "#8c5a3c", "#d9a05b", "#e8d5b5", "#f5efe0", "#6d7f5e", "#3f5d50", "#5b7a99", "#7a2233", "#4a2c3a", "#2b2124"];

const STATUS_LABEL: Record<Status, string> = {
  unopened: "未开封", using: "使用中", finished: "已用完", expired: "已过期", idle: "闲置",
};
const STATUS_COLOR: Record<Status, string> = {
  unopened: "var(--gold)", using: "var(--sage)", finished: "var(--dim)",
  expired: "var(--danger)", idle: "var(--warn)",
};

function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}
function addMonths(s: string, months: number): string {
  const d = parseDate(s);
  d.setMonth(d.getMonth() + months);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function effectiveExpiry(p: Product): string | null {
  if (p.expiryDate) return p.expiryDate;
  if (p.openedDate && p.paoMonths) return addMonths(p.openedDate, p.paoMonths);
  return null;
}
function daysLeft(p: Product): number | null {
  const exp = effectiveExpiry(p);
  if (!exp) return null;
  return Math.round((parseDate(exp).getTime() - parseDate(todayStr()).getTime()) / 86400000);
}
function daysSince(s: string | null): number | null {
  if (!s) return null;
  return Math.round((parseDate(todayStr()).getTime() - parseDate(s).getTime()) / 86400000);
}
function money(n: number): string {
  return `¥${n.toLocaleString("zh-CN", { maximumFractionDigits: n % 1 === 0 ? 0 : 2 })}`;
}
const norm = (s: string) => s.toLowerCase().replace(/[\s\-_/·.]/g, "");
function similar(
  a: { brand: string; name: string; shade: string },
  p: Product,
): boolean {
  const brandHit = !!norm(a.brand) && !!norm(p.brand) &&
    (norm(a.brand).includes(norm(p.brand)) || norm(p.brand).includes(norm(a.brand)));
  const nameHit = !!norm(a.name) && !!norm(p.name) &&
    (norm(a.name).includes(norm(p.name)) || norm(p.name).includes(norm(a.name)));
  const shadeHit = !!norm(a.shade) && !!norm(p.shade) &&
    (norm(a.shade) === norm(p.shade) || norm(a.shade).includes(norm(p.shade)) || norm(p.shade).includes(norm(a.shade)));
  return (brandHit && (nameHit || shadeHit)) || (nameHit && shadeHit) || (nameHit && !a.brand && !a.shade);
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-sm font-medium text-[var(--text)] mb-1";
const chipCls = "rounded-full border px-3 py-1.5 text-sm min-h-9";

function Stars({ value, onChange, label }: { value: number; onChange?: (v: number) => void; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role={onChange ? "radiogroup" : undefined} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n} type="button" disabled={!onChange}
          aria-label={`${label} ${n} 星`}
          onClick={() => onChange?.(value === n ? 0 : n)}
          className="min-h-9 min-w-8 text-lg leading-none disabled:min-h-0 disabled:min-w-0"
          style={{ color: n <= value ? "var(--gold)" : "var(--border)" }}
        >★</button>
      ))}
    </span>
  );
}

interface ProductValues {
  brand: string; name: string; category: string; shade: string; shadeColor: string;
  status: Status; quantity: number; price: number | null; purchaseDate: string | null;
  openedDate: string | null; expiryDate: string | null; paoMonths: number | null;
  location: string; rating: number; repurchase: "" | "yes" | "maybe" | "no"; notes: string;
}

function ProductForm({ initial, products, saving, onSubmit, onCancel }: {
  initial: Product | null;
  products: Product[];
  saving: boolean;
  onSubmit: (v: ProductValues) => void;
  onCancel: () => void;
}) {
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "唇妆");
  const [shade, setShade] = useState(initial?.shade ?? "");
  const [shadeColor, setShadeColor] = useState(initial?.shadeColor ?? "#a31621");
  const [status, setStatus] = useState<Status>(initial?.status ?? "unopened");
  const [quantity, setQuantity] = useState(String(initial?.quantity ?? 1));
  const [price, setPrice] = useState(initial?.price == null ? "" : String(initial.price));
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? "");
  const [openedDate, setOpenedDate] = useState(initial?.openedDate ?? "");
  const [expiryDate, setExpiryDate] = useState(initial?.expiryDate ?? "");
  const [pao, setPao] = useState(initial?.paoMonths == null ? "" : String(initial.paoMonths));
  const [location, setLocation] = useState(initial?.location ?? "");
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [repurchase, setRepurchase] = useState<ProductValues["repurchase"]>(initial?.repurchase ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [nameError, setNameError] = useState("");

  const dupes = useMemo(
    () => (name.trim() ? products.filter((p) => p.id !== initial?.id && p.status !== "finished" && similar({ brand, name, shade }, p)) : []),
    [brand, name, shade, products, initial],
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setNameError("先写产品名称，比如「丝绒哑光唇釉」"); return; }
    onSubmit({
      brand: brand.trim(), name: name.trim(), category, shade: shade.trim(), shadeColor,
      status, quantity: Math.max(1, parseInt(quantity, 10) || 1),
      price: price === "" ? null : Number(price),
      purchaseDate: purchaseDate || null,
      openedDate: openedDate || (status === "using" ? todayStr() : null),
      expiryDate: expiryDate || null,
      paoMonths: pao === "" ? null : parseInt(pao, 10),
      location: location.trim(), rating, repurchase, notes: notes.trim(),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls} htmlFor="pf-brand">品牌</label>
          <input id="pf-brand" {...FIELDS.addProduct.brand} className={inputCls} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="如 兰蔻" />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-category">品类</label>
          <select id="pf-category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor="pf-name">产品名称 *</label>
        <input id="pf-name" {...FIELDS.addProduct.name} className={inputCls} value={name} onChange={(e) => { setName(e.target.value); setNameError(""); }} placeholder="如 菁纯丝绒唇膏" />
        {nameError && <p className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{nameError}</p>}
      </div>
      {dupes.length > 0 && (
        <div className="rounded-xl border px-3 py-2.5 text-sm" style={{ borderColor: "var(--warn)", color: "var(--warn)" }} role="alert">
          梳妆台里已有相似的：{dupes.map((d) => `${d.brand} ${d.name}${d.shade ? `（${d.shade}）` : ""} · ${STATUS_LABEL[d.status]}`).join("；")}。确认不是重复买再保存。
        </div>
      )}
      <div>
        <label className={labelCls} htmlFor="pf-shade">色号</label>
        <input id="pf-shade" {...FIELDS.addProduct.shade} className={inputCls} value={shade} onChange={(e) => setShade(e.target.value)} placeholder="如 196 橘红 / #01 象牙白" />
      </div>
      <div>
        <span className={labelCls}>试色</span>
        <div className="flex flex-wrap items-center gap-2">
          {PALETTE.map((c) => (
            <button key={c} type="button" aria-label={`试色 ${c}`} onClick={() => setShadeColor(c)}
              className="h-9 w-9 rounded-full border-2"
              style={{ backgroundColor: c, borderColor: shadeColor === c ? "var(--accent)" : "var(--border)" }} />
          ))}
          <label className="flex items-center gap-1.5 text-sm text-[var(--dim)]">
            自定义
            <input type="color" aria-label="自定义试色" value={shadeColor} onChange={(e) => setShadeColor(e.target.value)} className="h-9 w-10 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent" />
          </label>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={labelCls} htmlFor="pf-status">状态</label>
          <select id="pf-status" className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-qty">数量</label>
          <input id="pf-qty" {...FIELDS.addProduct.quantity} className={inputCls} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-price">价格 ¥</label>
          <input id="pf-price" {...FIELDS.addProduct.price} className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="选填" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls} htmlFor="pf-purchase">购入日期</label>
          <input id="pf-purchase" type="date" className={inputCls} value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-opened">开封日期</label>
          <input id="pf-opened" type="date" className={inputCls} value={openedDate} onChange={(e) => setOpenedDate(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-expiry">保质期至</label>
          <input id="pf-expiry" type="date" className={inputCls} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-pao">开封后可用（月）</label>
          <input id="pf-pao" {...FIELDS.addProduct.paoMonths} className={inputCls} value={pao} onChange={(e) => setPao(e.target.value)} placeholder="瓶身小罐子数字" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls} htmlFor="pf-location">放在哪</label>
          <input id="pf-location" {...FIELDS.addProduct.location} className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="如 梳妆台左抽屉" />
        </div>
        <div>
          <label className={labelCls} htmlFor="pf-repurchase">会回购吗</label>
          <select id="pf-repurchase" className={inputCls} value={repurchase} onChange={(e) => setRepurchase(e.target.value as ProductValues["repurchase"])}>
            <option value="">还没想好</option>
            <option value="yes">会回购</option>
            <option value="maybe">看情况</option>
            <option value="no">不回购</option>
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium">好用程度</span>
        <Stars value={rating} onChange={setRating} label="好用程度" />
      </div>
      <div>
        <label className={labelCls} htmlFor="pf-notes">备注</label>
        <textarea id="pf-notes" {...FIELDS.addProduct.notes} className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="质地、适合场合、和谁叠涂好看…" />
      </div>
      <div className="flex gap-3 pb-2">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-[var(--border)] py-3 text-base">取消</button>
        <button type="submit" disabled={saving} className="flex-[2] rounded-xl py-3 text-base font-medium disabled:opacity-50" style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
          {saving ? "保存中…" : initial ? "保存修改" : "放上梳妆台"}
        </button>
      </div>
    </form>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [tab, setTab] = useState<"stock" | "motd" | "wish">("stock");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [checkQuery, setCheckQuery] = useState("");
  const [catFilter, setCatFilter] = useState("全部");
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [expiryOnly, setExpiryOnly] = useState(false);
  const [sort, setSort] = useState("expiry");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [confirmDeleteMotd, setConfirmDeleteMotd] = useState<number | null>(null);

  // MOTD form
  const [motdDate, setMotdDate] = useState(todayStr());
  const [motdTitle, setMotdTitle] = useState("");
  const [motdOccasion, setMotdOccasion] = useState("日常");
  const [motdRating, setMotdRating] = useState(0);
  const [motdNotes, setMotdNotes] = useState("");
  const [motdPicked, setMotdPicked] = useState<number[]>([]);
  const [motdError, setMotdError] = useState("");

  // Wishlist form
  const [wishBrand, setWishBrand] = useState("");
  const [wishName, setWishName] = useState("");
  const [wishCategory, setWishCategory] = useState("唇妆");
  const [wishShade, setWishShade] = useState("");
  const [wishColor, setWishColor] = useState("#c0392b");
  const [wishPrice, setWishPrice] = useState("");
  const [wishPriority, setWishPriority] = useState<"high" | "mid" | "low">("mid");
  const [wishReason, setWishReason] = useState("");
  const [wishError, setWishError] = useState("");

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "操作失败，请重试");
  const done = (msg: string) => { setNotice(msg); setError(""); invalidate(); };

  const saveProduct = useMutation({
    mutationFn: async (v: ProductValues) =>
      editing ? await api.updateProduct({ id: editing.id, ...v }) : await api.addProduct(v),
    onSuccess: () => { setFormOpen(false); setEditing(null); done(editing ? "已保存修改" : "已放上梳妆台"); },
    onError: fail,
  });
  const quick = useMutation({
    mutationFn: (a: { id: number; status: Status }) => api.quickStatus({ ...a, date: todayStr() }),
    onSuccess: (_d, a) => done(a.status === "using" ? "已开封，开始用吧" : `已标记为${STATUS_LABEL[a.status]}`),
    onError: fail,
  });
  const logUse = useMutation({
    mutationFn: (id: number) => api.logUse({ id, date: todayStr() }),
    onSuccess: () => done("记了一次使用"),
    onError: fail,
  });
  const delProduct = useMutation({
    mutationFn: (id: number) => api.deleteProduct({ id }),
    onSuccess: () => { setConfirmDelete(null); done("已从梳妆台移除"); },
    onError: fail,
  });
  const addMotd = useMutation({
    mutationFn: () => api.addMotd({
      date: motdDate, title: motdTitle.trim(), occasion: motdOccasion,
      rating: motdRating, notes: motdNotes.trim(), productIds: motdPicked,
    }),
    onSuccess: () => {
      setMotdTitle(""); setMotdNotes(""); setMotdRating(0); setMotdPicked([]); setMotdError("");
      done("MOTD 已记录，用到的产品各记了一次使用");
    },
    onError: fail,
  });
  const delMotd = useMutation({
    mutationFn: (id: number) => api.deleteMotd({ id }),
    onSuccess: () => { setConfirmDeleteMotd(null); done("已删除这条 MOTD"); },
    onError: fail,
  });
  const addWish = useMutation({
    mutationFn: () => api.addWishlist({
      brand: wishBrand.trim(), name: wishName.trim(), category: wishCategory,
      shade: wishShade.trim(), shadeColor: wishColor,
      price: wishPrice === "" ? null : Number(wishPrice),
      priority: wishPriority, reason: wishReason.trim(),
    }),
    onSuccess: () => {
      setWishBrand(""); setWishName(""); setWishShade(""); setWishPrice(""); setWishReason(""); setWishError("");
      done("已加入心愿单");
    },
    onError: fail,
  });
  const delWish = useMutation({
    mutationFn: (id: number) => api.deleteWishlist({ id }),
    onSuccess: () => done("已从心愿单移除"),
    onError: fail,
  });
  const buyWish = useMutation({
    mutationFn: (id: number) => api.buyWishlist({ id, date: todayStr() }),
    onSuccess: () => done("已买入并转入库存（未开封），去库存里补保质期吧"),
    onError: fail,
  });

  const products = state.data?.products ?? [];
  const motds = state.data?.motds ?? [];
  const wishlist = state.data?.wishlist ?? [];
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const using = products.filter((p) => p.status === "using");
  const unopened = products.filter((p) => p.status === "unopened");
  const expiring = products.filter((p) => {
    const d = daysLeft(p);
    return d != null && d <= 90 && p.status !== "finished" && p.status !== "expired";
  }).sort((a, b) => (daysLeft(a) ?? 0) - (daysLeft(b) ?? 0));
  const totalValue = products
    .filter((p) => p.status !== "finished" && p.status !== "expired")
    .reduce((s, p) => s + (p.price ?? 0) * p.quantity, 0);

  const checkMatches = useMemo(() => {
    const q = norm(checkQuery);
    if (!q) return [];
    return products.filter((p) =>
      norm(`${p.brand}${p.name}${p.shade}${p.category}`).includes(q) ||
      q.split("").length > 1 && similar({ brand: checkQuery, name: checkQuery, shade: checkQuery }, p),
    );
  }, [checkQuery, products]);

  const visible = useMemo(() => {
    let list = products.filter((p) =>
      (catFilter === "全部" || p.category === catFilter) &&
      (statusFilter === "all" || p.status === statusFilter) &&
      (!expiryOnly || expiring.some((e) => e.id === p.id)),
    );
    const dl = (p: Product) => daysLeft(p) ?? Number.MAX_SAFE_INTEGER;
    list = [...list].sort((a, b) => {
      if (sort === "expiry") return dl(a) - dl(b);
      if (sort === "recentUse") return (b.lastUsedDate ?? "").localeCompare(a.lastUsedDate ?? "");
      if (sort === "purchase") return (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? "");
      if (sort === "price") return (b.price ?? 0) - (a.price ?? 0);
      if (sort === "usage") return b.usageCount - a.usageCount;
      return `${a.brand}${a.name}`.localeCompare(`${b.brand}${b.name}`, "zh-CN");
    });
    return list;
  }, [products, catFilter, statusFilter, expiryOnly, sort, expiring]);

  const catsPresent = useMemo(
    () => ["全部", ...CATEGORIES.filter((c) => products.some((p) => p.category === c))],
    [products],
  );

  function expiryBadge(p: Product) {
    const d = daysLeft(p);
    if (p.status === "finished") return null;
    if (d == null) return <span className="text-xs text-[var(--dim)]">未填保质期</span>;
    const exp = effectiveExpiry(p);
    if (d < 0) return <span className="text-xs font-medium" style={{ color: "var(--danger)" }}>已过期 {-d} 天（{exp}）</span>;
    if (d <= 30) return <span className="text-xs font-medium" style={{ color: "var(--danger)" }}>还剩 {d} 天到期（{exp}）</span>;
    if (d <= 90) return <span className="text-xs font-medium" style={{ color: "var(--warn)" }}>还剩 {d} 天到期（{exp}）</span>;
    return <span className="text-xs text-[var(--dim)]">保质期至 {exp}</span>;
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-28">
        {/* 梳妆镜 hero */}
        <section className="mt-4 overflow-hidden rounded-3xl px-5 pb-5 pt-6" style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl leading-snug">今天的梳妆台</h1>
              <p className="mt-1 text-sm opacity-85">
                {products.length === 0
                  ? "把口红、粉底、精华都登记进来，开封和保质期一目了然，买之前先查有没有同款。"
                  : expiring.length > 0
                    ? `有 ${expiring.length} 件 90 天内到期，先用它们。`
                    : "没有临期的，安心慢慢用。"}
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                {[
                  { n: String(using.length), t: "使用中" },
                  { n: String(unopened.length), t: "未开封" },
                  { n: String(expiring.length), t: "临期" },
                  { n: totalValue > 0 ? money(totalValue) : "—", t: "库存价值" },
                ].map((s) => (
                  <div key={s.t} className="rounded-2xl bg-black/15 px-1 py-2.5">
                    <div className="truncate text-lg font-semibold leading-tight">{s.n}</div>
                    <div className="text-xs opacity-80">{s.t}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden shrink-0 rounded-t-full border-2 px-3 pb-3 pt-6 sm:block" style={{ borderColor: "var(--gold)", backgroundColor: "rgba(255,255,255,0.12)" }} aria-hidden="true">
              <div className="grid w-[72px] grid-cols-3 gap-1.5">
                {(using.length ? using.slice(0, 9).map((p) => p.shadeColor) : PALETTE.slice(0, 9)).map((c, i) => (
                  <span key={i} className="h-5 w-5 rounded-full border border-white/40" style={{ backgroundColor: c }} />
                ))}
              </div>
              <p className="mt-2 text-center text-[11px] opacity-85">{using.length ? "在用色号" : "试色盘"}</p>
            </div>
          </div>
        </section>

        {/* 买前查重复 */}
        <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <label className="font-display text-lg" htmlFor="check">买前查一查</label>
          <p className="mb-2 text-sm text-[var(--dim)]">输入品牌、产品名或色号，看看梳妆台里是不是已经有了。</p>
          <input id="check" className={inputCls} value={checkQuery} onChange={(e) => setCheckQuery(e.target.value)}
            placeholder="如：兰蔻 196 / 红棕色唇釉" aria-label="买前查重复" />
          {checkQuery.trim() && (
            checkMatches.length > 0 ? (
              <div className="mt-3 space-y-2" role="alert">
                <p className="text-sm font-medium" style={{ color: "var(--warn)" }}>已经有 {checkMatches.length} 件相似的，别重复买：</p>
                {checkMatches.map((p) => (
                  <div key={p.id} className="flex items-center gap-2.5 text-sm">
                    <span className="h-6 w-6 shrink-0 rounded-full border border-[var(--border)]" style={{ backgroundColor: p.shadeColor }} />
                    <span className="min-w-0 flex-1 truncate">{p.brand} {p.name}{p.shade ? ` · ${p.shade}` : ""}</span>
                    <span className="shrink-0 text-xs" style={{ color: STATUS_COLOR[p.status] }}>{STATUS_LABEL[p.status]}{p.quantity > 1 ? ` ×${p.quantity}` : ""}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm" style={{ color: "var(--sage)" }}>
                {products.length === 0 ? "库存还是空的，先把已有的登记进来，查重复才准。" : "库存里没找到相似的，这件不重复。"}
              </p>
            )
          )}
        </section>

        {(notice || error) && (
          <p role="status" className="mt-3 rounded-xl px-3 py-2 text-sm"
            style={{ backgroundColor: "var(--surface2)", color: error ? "var(--danger)" : "var(--text)" }}>
            {error || notice}
          </p>
        )}

        {/* 页签 */}
        <nav className="mt-5 flex gap-2" aria-label="梳妆台分区">
          {([
            { k: "stock" as const, t: `库存 ${products.length}` },
            { k: "motd" as const, t: `MOTD ${motds.length}` },
            { k: "wish" as const, t: `心愿单 ${wishlist.length}` },
          ]).map((t) => (
            <button key={t.k} type="button" onClick={() => setTab(t.k)} aria-pressed={tab === t.k}
              className="flex-1 rounded-full border py-2.5 text-base font-medium"
              style={tab === t.k
                ? { backgroundColor: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }
                : { borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
              {t.t}
            </button>
          ))}
        </nav>

        {state.isPending && <p className="py-10 text-center text-[var(--dim)]">正在打开梳妆台…</p>}
        {state.error && <p className="py-10 text-center" style={{ color: "var(--danger)" }}>没打开梳妆台，刷新再试。</p>}

        {state.data && tab === "stock" && (
          <section className="mt-4">
            {expiring.length > 0 && (
              <div className="mb-4 rounded-2xl border px-4 py-3" style={{ borderColor: "var(--warn)", backgroundColor: "var(--surface)" }}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium" style={{ color: "var(--warn)" }}>临期提醒 · {expiring.length} 件</h2>
                  <button type="button" className="text-sm underline" aria-pressed={expiryOnly}
                    onClick={() => setExpiryOnly(!expiryOnly)}>
                    {expiryOnly ? "看全部" : "只看临期"}
                  </button>
                </div>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {expiring.slice(0, 3).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.brand} {p.name}{p.shade ? ` · ${p.shade}` : ""}</span>
                      <span className="shrink-0" style={{ color: (daysLeft(p) ?? 99) <= 30 ? "var(--danger)" : "var(--warn)" }}>
                        {(daysLeft(p) ?? 0) < 0 ? `过期 ${-(daysLeft(p) ?? 0)} 天` : `剩 ${daysLeft(p)} 天`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="按品类筛选">
              {catsPresent.map((c) => (
                <button key={c} type="button" aria-pressed={catFilter === c} onClick={() => setCatFilter(c)}
                  className={chipCls}
                  style={catFilter === c
                    ? { backgroundColor: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }
                    : { borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
                  {c}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <select aria-label="按状态筛选" className={inputCls} value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | Status)}>
                <option value="all">全部状态</option>
                {(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <select aria-label="排序方式" className={inputCls} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="expiry">临期优先</option>
                <option value="recentUse">最近使用</option>
                <option value="usage">用得最多</option>
                <option value="purchase">最近购入</option>
                <option value="price">价格高到低</option>
                <option value="name">按名称</option>
              </select>
            </div>

            {products.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center">
                <div className="mb-4 flex justify-center gap-1.5" aria-hidden="true">
                  {PALETTE.slice(0, 8).map((c) => (
                    <span key={c} className="h-7 w-7 rounded-full border border-[var(--border)]" style={{ backgroundColor: c }} />
                  ))}
                </div>
                <p className="font-display text-xl">梳妆台还空着</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--dim)]">
                  从最常用的一支开始登记：品牌、色号、开封日期和保质期填上，之后临期会提醒你，买新的时候也能先查重复。
                </p>
                <button type="button" onClick={() => { setEditing(null); setFormOpen(true); }}
                  className="mt-5 rounded-full px-6 py-3 font-medium"
                  style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
                  登记第一件
                </button>
              </div>
            ) : visible.length === 0 ? (
              <p className="py-10 text-center text-[var(--dim)]">这个筛选下没有产品，换个品类或状态看看。</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {visible.map((p) => {
                  const idleDays = p.status === "using" ? daysSince(p.lastUsedDate ?? p.openedDate) : null;
                  return (
                    <li key={p.id} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      <div className="flex gap-3.5">
                        <span className="mt-0.5 h-14 w-14 shrink-0 rounded-full border-4"
                          style={{ backgroundColor: p.shadeColor, borderColor: "var(--surface2)" }}
                          role="img" aria-label={`${p.shade || p.category}试色`} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-medium leading-snug">
                              {p.brand && <span className="text-[var(--dim)]">{p.brand} </span>}{p.name}
                              {p.quantity > 1 && <span className="text-[var(--dim)]"> ×{p.quantity}</span>}
                            </h3>
                            <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium"
                              style={{ color: STATUS_COLOR[p.status], border: `1px solid ${STATUS_COLOR[p.status]}` }}>
                              {STATUS_LABEL[p.status]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm text-[var(--dim)]">
                            {[p.category, p.shade, p.location].filter(Boolean).join(" · ")}
                            {p.price != null && ` · ${money(p.price)}`}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            {expiryBadge(p)}
                            {p.openedDate && <span className="text-xs text-[var(--dim)]">{p.openedDate} 开封</span>}
                            {p.usageCount > 0 && (
                              <span className="text-xs text-[var(--dim)]">
                                用了 {p.usageCount} 次{p.price != null ? ` · 单次约 ${money(p.price / p.usageCount)}` : ""}
                              </span>
                            )}
                            {idleDays != null && idleDays >= 90 && (
                              <span className="text-xs" style={{ color: "var(--warn)" }}>{idleDays} 天没用了</span>
                            )}
                            {p.repurchase === "yes" && <span className="text-xs" style={{ color: "var(--sage)" }}>会回购</span>}
                            {p.repurchase === "no" && <span className="text-xs text-[var(--dim)]">不回购</span>}
                          </div>
                          {p.rating > 0 && <div className="mt-0.5"><Stars value={p.rating} label={`${p.name}好用程度`} /></div>}
                          {p.notes && <p className="mt-1 text-sm text-[var(--dim)]">{p.notes}</p>}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                        {p.status === "unopened" && (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--sage)", color: "var(--sage)" }}
                            onClick={() => quick.mutate({ id: p.id, status: "using" })}>今天开封</button>
                        )}
                        {(p.status === "using" || p.status === "idle") && (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
                            onClick={() => logUse.mutate(p.id)}>用一次</button>
                        )}
                        {p.status === "idle" && (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }}
                            onClick={() => quick.mutate({ id: p.id, status: "using" })}>恢复使用</button>
                        )}
                        {p.status === "using" && (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }}
                            onClick={() => quick.mutate({ id: p.id, status: "idle" })}>先闲置</button>
                        )}
                        {(p.status === "using" || p.status === "idle" || p.status === "unopened") && (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }}
                            onClick={() => quick.mutate({ id: p.id, status: "finished" })}>用完了</button>
                        )}
                        <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }}
                          onClick={() => { setEditing(p); setFormOpen(true); }}>编辑</button>
                        {confirmDelete === p.id ? (
                          <>
                            <button type="button" className={chipCls} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
                              onClick={() => delProduct.mutate(p.id)}>确定删除</button>
                            <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }}
                              onClick={() => setConfirmDelete(null)}>取消</button>
                          </>
                        ) : (
                          <button type="button" className={chipCls} style={{ borderColor: "var(--border)", color: "var(--dim)" }}
                            onClick={() => setConfirmDelete(p.id)}>删除</button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {state.data && tab === "motd" && (
          <section className="mt-4">
            <form className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4" onSubmit={(e) => {
              e.preventDefault();
              if (!motdTitle.trim() && motdPicked.length === 0) { setMotdError("至少选一件用到的产品，或给今天的妆起个名字"); return; }
              addMotd.mutate();
            }}>
              <h2 className="font-display text-lg">记一次今日妆容</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="mf-date">日期</label>
                  <input id="mf-date" type="date" className={inputCls} value={motdDate} onChange={(e) => setMotdDate(e.target.value)} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="mf-occasion">场合</label>
                  <select id="mf-occasion" className={inputCls} value={motdOccasion} onChange={(e) => setMotdOccasion(e.target.value)}>
                    {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              </div>
              <div className="mt-3">
                <label className={labelCls} htmlFor="mf-title">妆容名</label>
                <input id="mf-title" {...FIELDS.addMotd.title} className={inputCls} value={motdTitle} onChange={(e) => setMotdTitle(e.target.value)} placeholder="如 红棕通勤妆 / 白开水伪素颜" />
              </div>
              <div className="mt-3">
                <span className={labelCls}>用到了哪些（点选）</span>
                {products.filter((p) => p.status !== "finished" && p.status !== "expired").length === 0 ? (
                  <p className="text-sm text-[var(--dim)]">库存里还没有可用产品，先去库存登记，MOTD 就能点选了。</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {products.filter((p) => p.status !== "finished" && p.status !== "expired").map((p) => {
                      const picked = motdPicked.includes(p.id);
                      return (
                        <button key={p.id} type="button" aria-pressed={picked}
                          onClick={() => setMotdPicked(picked ? motdPicked.filter((x) => x !== p.id) : [...motdPicked, p.id])}
                          className="flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-sm"
                          style={picked
                            ? { backgroundColor: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }
                            : { borderColor: "var(--border)" }}>
                          <span className="h-4 w-4 rounded-full border border-white/50" style={{ backgroundColor: p.shadeColor }} />
                          {p.brand} {p.name}{p.shade ? ` ${p.shade}` : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="text-sm font-medium">今天这妆</span>
                <Stars value={motdRating} onChange={setMotdRating} label="妆容满意度" />
              </div>
              <div className="mt-2">
                <label className={labelCls} htmlFor="mf-notes">备注</label>
                <textarea id="mf-notes" {...FIELDS.addMotd.notes} className={inputCls} rows={2} value={motdNotes} onChange={(e) => setMotdNotes(e.target.value)} placeholder="持妆怎么样、哪步翻车了、下次怎么改…" />
              </div>
              {motdError && <p className="mt-2 text-sm" style={{ color: "var(--danger)" }}>{motdError}</p>}
              <button type="submit" disabled={addMotd.isPending} className="mt-4 w-full rounded-xl py-3 font-medium disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
                {addMotd.isPending ? "保存中…" : "保存 MOTD"}
              </button>
            </form>

            {motds.length === 0 ? (
              <p className="py-10 text-center text-[var(--dim)]">还没有 MOTD。化完妆顺手记一笔，慢慢就知道哪些产品最常被翻牌。</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {motds.map((m) => (
                  <li key={m.id} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg leading-snug">{m.title || `${m.occasion}妆`}</h3>
                        <p className="text-sm text-[var(--dim)]">{m.date} · {m.occasion}</p>
                      </div>
                      {m.rating > 0 && <Stars value={m.rating} label="妆容满意度" />}
                    </div>
                    {m.productIds.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.productIds.map((pid) => {
                          const p = byId.get(pid);
                          if (!p) return null;
                          return (
                            <span key={pid} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm" style={{ backgroundColor: "var(--surface2)" }}>
                              <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: p.shadeColor }} />
                              {p.brand} {p.name}{p.shade ? ` ${p.shade}` : ""}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {m.notes && <p className="mt-2 text-sm text-[var(--dim)]">{m.notes}</p>}
                    <div className="mt-3 border-t border-[var(--border)] pt-2.5">
                      {confirmDeleteMotd === m.id ? (
                        <span className="flex gap-1.5">
                          <button type="button" className={chipCls} style={{ borderColor: "var(--danger)", color: "var(--danger)" }} onClick={() => delMotd.mutate(m.id)}>确定删除</button>
                          <button type="button" className={chipCls} style={{ borderColor: "var(--border)" }} onClick={() => setConfirmDeleteMotd(null)}>取消</button>
                        </span>
                      ) : (
                        <button type="button" className={chipCls} style={{ borderColor: "var(--border)", color: "var(--dim)" }} onClick={() => setConfirmDeleteMotd(m.id)}>删除</button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {state.data && tab === "wish" && (
          <section className="mt-4">
            <form className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4" onSubmit={(e) => {
              e.preventDefault();
              if (!wishName.trim()) { setWishError("先写想买的产品名称"); return; }
              addWish.mutate();
            }}>
              <h2 className="font-display text-lg">想买的先放这儿</h2>
              <p className="text-sm text-[var(--dim)]">加入时会自动和库存比对，已有相似的会标出来，冷静一下再买。</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="wf-brand">品牌</label>
                  <input id="wf-brand" {...FIELDS.addWishlist.brand} className={inputCls} value={wishBrand} onChange={(e) => setWishBrand(e.target.value)} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="wf-category">品类</label>
                  <select id="wf-category" className={inputCls} value={wishCategory} onChange={(e) => setWishCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="mt-3">
                <label className={labelCls} htmlFor="wf-name">产品名称 *</label>
                <input id="wf-name" {...FIELDS.addWishlist.name} className={inputCls} value={wishName} onChange={(e) => { setWishName(e.target.value); setWishError(""); }} />
                {wishError && <p className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{wishError}</p>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="wf-shade">色号</label>
                  <input id="wf-shade" {...FIELDS.addWishlist.shade} className={inputCls} value={wishShade} onChange={(e) => setWishShade(e.target.value)} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="wf-price">参考价 ¥</label>
                  <input id="wf-price" {...FIELDS.addWishlist.price} className={inputCls} value={wishPrice} onChange={(e) => setWishPrice(e.target.value)} placeholder="选填" />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">试色</span>
                {PALETTE.slice(0, 10).map((c) => (
                  <button key={c} type="button" aria-label={`心愿试色 ${c}`} onClick={() => setWishColor(c)}
                    className="h-8 w-8 rounded-full border-2"
                    style={{ backgroundColor: c, borderColor: wishColor === c ? "var(--accent)" : "var(--border)" }} />
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="wf-priority">想要程度</label>
                  <select id="wf-priority" className={inputCls} value={wishPriority} onChange={(e) => setWishPriority(e.target.value as "high" | "mid" | "low")}>
                    <option value="high">很想要</option>
                    <option value="mid">有点想</option>
                    <option value="low">先收藏</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="wf-reason">为什么想买</label>
                  <input id="wf-reason" {...FIELDS.addWishlist.reason} className={inputCls} value={wishReason} onChange={(e) => setWishReason(e.target.value)} placeholder="如 被种草、旧的快用完" />
                </div>
              </div>
              <button type="submit" disabled={addWish.isPending} className="mt-4 w-full rounded-xl py-3 font-medium disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
                {addWish.isPending ? "保存中…" : "加入心愿单"}
              </button>
            </form>

            {wishlist.length === 0 ? (
              <p className="py-10 text-center text-[var(--dim)]">心愿单空着。刷到种草先放这儿，过几天还想要再买。</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {wishlist.map((w: Wish) => {
                  const dupes = products.filter((p) => p.status !== "finished" && similar(w, p));
                  return (
                    <li key={w.id} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      <div className="flex gap-3.5">
                        <span className="mt-0.5 h-12 w-12 shrink-0 rounded-full border-4" style={{ backgroundColor: w.shadeColor, borderColor: "var(--surface2)" }} role="img" aria-label={`${w.shade || w.category}试色`} />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-medium leading-snug">
                            {w.brand && <span className="text-[var(--dim)]">{w.brand} </span>}{w.name}
                          </h3>
                          <p className="text-sm text-[var(--dim)]">
                            {[w.category, w.shade, w.price != null ? money(w.price) : "", w.priority === "high" ? "很想要" : w.priority === "low" ? "先收藏" : "有点想"].filter(Boolean).join(" · ")}
                          </p>
                          {w.reason && <p className="mt-0.5 text-sm text-[var(--dim)]">{w.reason}</p>}
                          {dupes.length > 0 ? (
                            <p className="mt-1.5 text-sm font-medium" style={{ color: "var(--warn)" }}>
                              库存里已有相似的：{dupes.map((d) => `${d.brand} ${d.name}${d.shade ? `（${d.shade}）` : ""}`).join("；")}，先用完再说？
                            </p>
                          ) : (
                            <p className="mt-1.5 text-sm" style={{ color: "var(--sage)" }}>库存里没有相似的，不重复。</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex gap-1.5 border-t border-[var(--border)] pt-3">
                        <button type="button" className={chipCls} style={{ borderColor: "var(--sage)", color: "var(--sage)" }}
                          onClick={() => buyWish.mutate(w.id)}>买了，入库</button>
                        <button type="button" className={chipCls} style={{ borderColor: "var(--border)", color: "var(--dim)" }}
                          onClick={() => delWish.mutate(w.id)}>不想买了</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </main>

      <button type="button" aria-label="登记新产品"
        onClick={() => { setEditing(null); setFormOpen(true); }}
        className="fixed bottom-safe-offset-5 right-5 z-20 rounded-full px-5 py-3.5 font-medium shadow-lg"
        style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
        ＋ 登记
      </button>

      {formOpen && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 sm:items-center" role="dialog" aria-modal="true" aria-label={editing ? "编辑产品" : "登记新产品"}>
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--bg)] p-5 pb-safe sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl">{editing ? "编辑产品" : "登记新产品"}</h2>
              <button type="button" aria-label="关闭" onClick={() => { setFormOpen(false); setEditing(null); }}
                className="min-h-9 min-w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg leading-none">×</button>
            </div>
            <ProductForm
              key={editing?.id ?? "new"}
              initial={editing}
              products={products}
              saving={saveProduct.isPending}
              onSubmit={(v) => saveProduct.mutate(v)}
              onCancel={() => { setFormOpen(false); setEditing(null); }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

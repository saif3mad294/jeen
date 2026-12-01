import { createClient } from "@supabase/supabase-js";
import media from "../public/media/catalog.json";
const url = import.meta.env.VITE_SUPABASE_URL,
  key =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;
export type Piece = {
  id: string;
  slug: string;
  name: string;
  color: string;
  images: Record<string, string>;
  category: string;
  price: number | null;
  original: number | null;
  variants: any[];
  description: string;
  material?: string;
  care?: string;
  size_guide?: string;
  featured?: boolean;
  new_arrival?: boolean;
  created_at?: string;
  collections?: string[];
  popularity?: number;
};
export const archive: Piece[] = media.map((m) => ({
  ...m,
  images: Object.fromEntries(
    Object.entries(m.images).filter(([, v]) => v),
  ) as Record<string, string>,
  id: m.slug,
  category: m.slug.startsWith("hoodie") ? "Hoodies" : "Crewnecks",
  price: null,
  original: null,
  variants: ["M", "XL", "XXL"].map((size) => ({
    id: m.slug + "-" + size,
    size,
    color: m.color,
    stock: null,
  })),
  description: "",
}));
export const defaults = {
  brand: "JEEN",
  headline: "JEEN",
  hero: "/media/hero.webp",
  mobile_hero: "/media/hero-mobile.webp",
  button: "Shop the collection",
  background: "#f5f2eb",
  announcement: "",
  cod: true,
};
async function fetchCatalog() {
  const data: any[] = [];
  for (let start = 0; ; start += 200) {
    const page = await db!
      .from("products")
      .select(
        "*,categories(name),product_images(*),product_variants(*),collection_products(collections(name))",
      )
      .eq("published", true)
      .order("position")
      .order("id")
      .range(start, start + 199);
    if (page.error) return { data: null, error: page.error };
    data.push(...page.data);
    if (page.data.length < 200) return { data, error: null };
  }
}
export async function loadStore() {
  if (!db)
    return {
      pieces: archive,
      config: defaults,
      sections: ["Campaign", "Collection", "Lookbook"],
      links: [],
    };
  const [catalog, settings, sections, links, popularity, groups, pages] =
    await Promise.all([
      fetchCatalog(),
      db.from("website_settings").select("data").eq("id", "published").single(),
      db
        .from("homepage_sections")
        .select("name")
        .eq("visible", true)
        .order("position"),
      db.from("navigation_links").select("*").order("position"),
      db.rpc("product_popularity"),
      db.from("collections").select("*").eq("visible", true).order("position"),
      db
        .from("content_pages")
        .select("id,title")
        .eq("published", true)
        .order("title"),
    ]);
  for (const r of [
    catalog,
    settings,
    sections,
    links,
    popularity,
    groups,
    pages,
  ])
    if (r.error) throw Error(r.error.message);
  const pieces: Piece[] = (catalog.data || []).map((p: any) => ({
    ...p,
    popularity: Number(
      popularity.data?.find((x) => x.product_id === p.id)?.qty || 0,
    ),
    images: Object.fromEntries(
      p.product_images
        .sort((a, b) => a.position - b.position)
        .map((i) => [i.kind, i.url]),
    ),
    variants: p.product_variants,
    category: p.categories?.name || "",
    color: [...new Set(p.product_variants.map((v) => v.color))].join(", "),
    price: p.sale_price ?? p.price,
    original: p.sale_price ? p.price : null,
    collections: p.collection_products
      .map((c) => c.collections?.name)
      .filter(Boolean),
  }));
  return {
    pieces,
    config: { ...defaults, ...settings.data?.data },
    sections: (sections.data || []).map((s) =>
      s.name === "The rail" ? "Collection" : s.name,
    ),
    links: links.data || [],
    groups: groups.data || [],
    pages: pages.data || [],
  };
}
export const money = (v: number) =>
  new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
  }).format(v);
export async function api(action: string, p: any) {
  const r = await fetch("/api/store", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, p }),
  });
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("Order service is unavailable");
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Please try again");
  return data;
}

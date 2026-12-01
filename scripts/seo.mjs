import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
const origin =
  process.env.VITE_SITE_URL || process.env.DEPLOY_PRIME_URL || process.env.URL;
if (!origin) process.exit(0);
const base = new URL(origin).origin;
const template = await readFile("dist/index.html", "utf8");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const key =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;
let products,
  brand = "JEEN";
if (key && process.env.VITE_SUPABASE_URL) {
  const db = createClient(process.env.VITE_SUPABASE_URL, key);
  products = [];
  for (let i = 0; ; i += 200) {
    const { data, error } = await db
      .from("products")
      .select(
        "name,slug,description,price,sale_price,product_images(url,kind),product_variants(stock)",
      )
      .eq("published", true)
      .order("id")
      .range(i, i + 199);
    if (error) throw error;
    products.push(...data);
    if (data.length < 200) break;
  }
  const s = await db
    .from("website_settings")
    .select("data")
    .eq("id", "published")
    .single();
  brand = s.data?.data?.brand || brand;
} else
  products = JSON.parse(await readFile("public/media/catalog.json", "utf8"));
const urls = [base + "/", base + "/shop", base + "/about", base + "/contact"];
for (const p of products) {
  if (!/^[a-z0-9-]+$/.test(p.slug)) continue;
  const title = [p.name, p.color, brand].filter(Boolean).join(" · "),
    url = base + "/products/" + p.slug;
  const desc = p.description || title,
    photo = new URL(
      p.images?.front ||
        p.product_images?.find((i) => i.kind === "front")?.url ||
        "/media/hero.webp",
      base,
    ).href;
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: photo,
    description: desc,
    brand: { "@type": "Brand", name: brand },
  };
  if (p.price != null)
    data.offers = {
      "@type": "Offer",
      priceCurrency: "EGP",
      price: p.sale_price ?? p.price,
      availability:
        "https://schema.org/" +
        (p.product_variants?.some((v) => v.stock > 0)
          ? "InStock"
          : "OutOfStock"),
      url,
    };
  const head =
    "<title>" +
    esc(title) +
    '</title><meta name="description" content="' +
    esc(desc) +
    '"><meta property="og:title" content="' +
    esc(title) +
    '"><meta property="og:description" content="' +
    esc(desc) +
    '"><meta property="og:image" content="' +
    esc(photo) +
    '"><link rel="canonical" href="' +
    esc(url) +
    '"><script type="application/ld+json">' +
    JSON.stringify(data).replaceAll("<", "\\u003c") +
    "</script>";
  const html = template
    .replace(
      /<title>.*?<\/title>|<meta (?:name="description"|property="og:[^"]+")[^>]*>/g,
      "",
    )
    .replace("</head>", head + "</head>");
  await mkdir("dist/products/" + p.slug, { recursive: true });
  await writeFile("dist/products/" + p.slug + "/index.html", html);
  urls.push(url);
}
await writeFile(
  "dist/sitemap.xml",
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((u) => "<url><loc>" + esc(u) + "</loc></url>").join("") +
    "</urlset>",
);
await writeFile(
  "dist/robots.txt",
  (await readFile("public/robots.txt", "utf8")) +
    "\nSitemap: " +
    base +
    "/sitemap.xml\n",
);

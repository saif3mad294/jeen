import { platforms, profileUrl } from "./social";
import React, { useEffect, useState } from "react";
import { prepareMedia } from "./upload";
import { db, money, defaults } from "./store";
const entities = {
  products:
    "slug name category_id description material care size_guide price sale_price published featured new_arrival position",
  product_variants: "product_id size color sku stock low_stock",
  product_images: "product_id kind url position",
  categories: "name",
  collections: "name cover visible position",
  collection_products: "collection_id product_id",
  shipping_zones: "name fee",
  discount_codes: "code kind value minimum expires_at usage_limit",
  homepage_sections: "name position visible",
  navigation_links: "name path position",
  content_pages: "id title body published",
};
const bools = "published featured new_arrival visible".split(" "),
  nums =
    "position price low_stock sale_price stock fee value minimum usage_limit".split(
      " ",
    );
function csv(rows: any[]) {
  const keys = Object.keys(rows[0] || {});
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const url = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          [
            keys,
            ...rows.map((r) =>
              keys.map((k) =>
                typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k],
              ),
            ),
          ]
            .map((row) => row.map(cell).join(","))
            .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "jeen-export.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const client = db!;
async function rows(table: string, columns = "*") {
  const all: any[] = [];
  for (let offset = 0; ; offset += 500) {
    const r = await client
      .from(table)
      .select(columns)
      .order("id")
      .range(offset, offset + 499);
    if (r.error) throw Error(r.error.message);
    all.push(...r.data);
    if (r.data.length < 500) return all;
  }
}
function Editor({ table, refresh }: { table: string; refresh: () => void }) {
  const [list, set] = useState<any[]>([]),
    [form, f] = useState<any>({}),
    [id, edit] = useState(""),
    [msg, m] = useState(""),
    [refs, look] = useState<any>({}),
    [query, q] = useState("");
  const fields = entities[table].split(" ");
  async function reload() {
    try {
      set(await rows(table));
      const deps = {};
      for (const [key, t] of Object.entries({
        product_id: "products",
        category_id: "categories",
        collection_id: "collections",
      }))
        if (fields.includes(key)) deps[key] = await rows(t);
      look(deps);
    } catch (e: any) {
      m(e.message);
    }
  }
  useEffect(() => {
    reload();
  }, [table]);
  async function save(e) {
    e.preventDefault();
    const obj = {};
    for (const k of fields) {
      if (bools.includes(k)) obj[k] = !!form[k];
      else if (form[k] !== undefined)
        obj[k] =
          form[k] === "" &&
          (nums.includes(k) || k.endsWith("_id") || k === "expires_at")
            ? null
            : form[k];
    }
    const r = id
      ? await client.from(table).update(obj).eq("id", id)
      : await client.from(table).insert(obj);
    m(r.error?.message || "Saved");
    if (!r.error) {
      f({});
      edit("");
      reload();
      refresh();
    }
  }
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    try {
      for (const original of files) {
        const file = await prepareMedia(original);
        const bucket = file.type.startsWith("video/")
          ? "product-videos"
          : table === "collections"
            ? "collection-images"
            : "product-images";
        const path =
          crypto.randomUUID() + "-" + file.name.replace(/[^a-z0-9.]/gi, "");
        const r = await client.storage.from(bucket).upload(path, file);
        if (r.error) throw r.error;
        const url = client.storage.from(bucket).getPublicUrl(path)
          .data.publicUrl;
        if (files.length === 1) {
          f({ ...form, [table === "collections" ? "cover" : "url"]: url });
          m("Uploaded. Save to attach.");
        } else {
          if (!form.product_id) throw Error("Select a product first");
          const r = await client
            .from(table)
            .insert({ product_id: form.product_id, kind: path, url });
          if (r.error) throw r.error;
        }
      }
      reload();
    } catch (e: any) {
      m(e.message);
    }
  }
  return (
    <section>
      <h2>{table.replaceAll("_", " ")}</h2>
      <label>
        Find record
        <input value={query} onChange={(e) => q(e.target.value)} />
      </label>
      <div className="records">
        {list
          .filter((x) =>
            JSON.stringify(x).toLowerCase().includes(query.toLowerCase()),
          )
          .map((x) => (
            <button
              key={x.id}
              onClick={() => {
                edit(x.id);
                f(x);
                m("");
              }}
            >
              {x.name || x.title || x.code || x.sku || x.kind || x.id}{" "}
              {x.slug && " / " + x.slug}
            </button>
          ))}
      </div>
      <h3>{id ? "Edit record" : "New record"}</h3>
      <form onSubmit={save}>
        <div className="formGrid">
          {fields.map((k) => (
            <label key={k}>
              {k.replaceAll("_", " ")}
              {bools.includes(k) ? (
                <input
                  type="checkbox"
                  checked={!!form[k]}
                  onChange={(e) => f({ ...form, [k]: e.target.checked })}
                />
              ) : refs[k] ? (
                <select
                  value={form[k] || ""}
                  onChange={(e) => f({ ...form, [k]: e.target.value })}
                >
                  <option value="">Choose</option>
                  {refs[k].map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.slug || x.name}
                    </option>
                  ))}
                </select>
              ) : ["description", "body", "care", "size_guide"].includes(k) ? (
                <textarea
                  value={form[k] || ""}
                  onChange={(e) => f({ ...form, [k]: e.target.value })}
                />
              ) : (
                <input
                  type={
                    nums.includes(k)
                      ? "number"
                      : k === "expires_at"
                        ? "datetime-local"
                        : "text"
                  }
                  step="any"
                  value={form[k] ?? ""}
                  onChange={(e) => f({ ...form, [k]: e.target.value })}
                />
              )}
            </label>
          ))}
        </div>
        {["product_images", "collections"].includes(table) && (
          <label>
            Upload media
            <input
              type="file"
              multiple={table === "product_images" && !!form.product_id}
              accept="image/png,image/jpeg,image/webp,video/mp4"
              onChange={(e) => upload(e.target.files)}
            />
          </label>
        )}
        <div className="controls">
          <button className="btn">Save</button>
          <button
            type="button"
            onClick={() => {
              f({});
              edit("");
            }}
          >
            New record
          </button>
          {id && (
            <>
              <button
                type="button"
                onClick={() => {
                  edit("");
                  f({
                    ...form,
                    slug: form.slug ? form.slug + "-copy" : undefined,
                    published: false,
                  });
                }}
              >
                Duplicate as draft
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!confirm("Delete this record?")) return;
                  const r = await client.from(table).delete().eq("id", id);
                  m(r.error?.message || "Deleted");
                  if (!r.error) {
                    edit("");
                    f({});
                    reload();
                    refresh();
                  }
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
      </form>
      <p role="status">{msg}</p>
    </section>
  );
}
function Content({ refresh }) {
  const [data, set] = useState<any>({}),
    [msg, m] = useState(""),
    [mobile, size] = useState(false);
  useEffect(() => {
    rows("website_settings")
      .then((r) =>
        set({
          ...defaults,
          ...r.find((x) => x.id === "published")?.data,
          ...r.find((x) => x.id === "draft")?.data,
        }),
      )
      .catch((e) => m(e.message));
  }, []);
  async function save(id) {
    const invalid = platforms.find(
      (p) => data[p.key]?.trim() && !profileUrl(p, data[p.key]),
    );
    if (invalid) {
      m("Check the " + invalid.name + " link");
      return;
    }
    const r = await client.from("website_settings").upsert({ id, data });
    m(r.error?.message || "Saved " + id);
    if (!r.error) refresh();
  }
  return (
    <section>
      <h2>Campaign & store settings</h2>
      <fieldset>
        <legend>Social media</legend>
        <div className="formGrid">
          {platforms.map((p) => (
            <label key={p.key}>
              {p.name}
              <input
                value={data[p.key] || ""}
                placeholder={
                  p.key === "whatsapp"
                    ? "WhatsApp link or phone number"
                    : "https://" + p.host + "/…"
                }
                onChange={(e) => set({ ...data, [p.key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="formGrid">
        {"brand story shipping_policy return_policy contact headline hero_description button destination hero mobile_hero hero_video logo primary background font announcement contact_email instapay vodafone free_shipping"
          .split(" ")
          .map((k) => (
            <label key={k}>
              {k.replaceAll("_", " ")}
              <input
                value={data[k] || ""}
                onChange={(e) => set({ ...data, [k]: e.target.value })}
              />
            </label>
          ))}
        {["cod", "maintenance", "rtl"].map((k) => (
          <label key={k}>
            {k}
            <input
              type="checkbox"
              checked={!!data[k]}
              onChange={(e) => set({ ...data, [k]: e.target.checked })}
            />
          </label>
        ))}
      </div>
      <label>
        Upload campaign image
        <input
          type="file"
          accept="image/png,image/webp,image/jpeg"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const name = crypto.randomUUID();
            const r = await client.storage
              .from("hero-media")
              .upload(name, file);
            if (r.error) m(r.error.message);
            else
              set({
                ...data,
                hero: client.storage.from("hero-media").getPublicUrl(name).data
                  .publicUrl,
              });
          }}
        />
      </label>
      <button onClick={() => size(!mobile)}>
        Preview {mobile ? "desktop" : "mobile"}
      </button>
      <div
        className="preview"
        style={{ maxWidth: mobile ? 360 : 850, background: data.background }}
      >
        <img src={(mobile && data.mobile_hero) || data.hero} />
        <strong>{data.headline}</strong>
        <span>{data.button}</span>
      </div>
      <div className="controls">
        <button onClick={() => save("draft")}>Save draft</button>
        <button className="btn" onClick={() => save("published")}>
          Publish
        </button>
      </div>
      <p>{msg}</p>
    </section>
  );
}
function Operations({ tab }) {
  const [orders, set] = useState<any[]>([]),
    [variants, v] = useState<any[]>([]),
    [products, pr] = useState<any[]>([]),
    [query, q] = useState(""),
    [from, f] = useState(""),
    [to, t] = useState(""),
    [msg, m] = useState(""),
    [sel, s] = useState<any>(null),
    [extra, other] = useState<any[]>([]),
    [period, periodSet] = useState("Daily");
  async function load() {
    try {
      const [o, p, a] = await Promise.all([
        rows("orders", "*,payments(*),order_items(*),order_status_history(*)"),
        rows("products"),
        rows("product_variants"),
      ]);
      set(o.sort((a, b) => b.created_at.localeCompare(a.created_at)));
      v(a);
      pr(p);
      if (tab === "Messages") other(await rows("contact_messages"));
      if (tab === "Newsletter") other(await rows("newsletter_subscribers"));
    } catch (e: any) {
      m(e.message);
    }
  }
  useEffect(() => {
    load();
  }, [tab]);
  const data = orders.filter(
    (o) =>
      (!from || o.created_at.slice(0, 10) >= from) &&
      (!to || o.created_at.slice(0, 10) <= to) &&
      JSON.stringify([o.id, o.delivery, o.status])
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const active = data.filter(
      (o) => !["Cancelled", "Returned", "Pending"].includes(o.status),
    ),
    customers = new Map<string, any>();
  for (const o of data) {
    const k = o.delivery.phone;
    const c = customers.get(k) || { ...o.delivery, orders: [], total: 0 };
    c.orders.push(o.id);
    if (active.includes(o)) c.total += Number(o.total);
    customers.set(k, c);
  }
  const best = {},
    days = {};
  for (const o of active) {
    const date = new Date(o.created_at);
    if (period === "Weekly")
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const day = date.toISOString().slice(0, period === "Monthly" ? 7 : 10);
    days[day] = (days[day] || 0) + o.total;
    for (const i of o.order_items)
      best[i.description] = (best[i.description] || 0) + i.qty;
  }
  return (
    <section>
      <h2>{tab}</h2>
      <div className="formGrid">
        <label>
          Search
          <input
            value={query}
            onChange={(e) => q(e.target.value)}
            placeholder="Order, customer, phone or status"
          />
        </label>
        <label>
          From
          <input type="date" value={from} onChange={(e) => f(e.target.value)} />
        </label>
        <label>
          Through
          <input type="date" value={to} onChange={(e) => t(e.target.value)} />
        </label>
      </div>
      {tab === "Overview" ? (
        <>
          <div className="metrics">
            {Object.entries({
              "Verified revenue": money(
                active
                  .filter((o) => o.payments?.verified)
                  .reduce((a, o) => a + o.total, 0),
              ),
              "Confirmed sales": active.length,
              Orders: data.length,
              Pending: data.filter((o) => o.status === "Pending").length,
              Delivered: data.filter((o) => o.status === "Delivered").length,
              Cancelled: data.filter((o) => o.status === "Cancelled").length,
              Products: products.length,
              Customers: customers.size,
              "Low stock": variants.filter(
                (v) => v.stock && v.stock <= v.low_stock,
              ).length,
              "Out of stock": variants.filter((v) => !v.stock).length,
            }).map(([k, n]) => (
              <div key={k}>
                <small>{k}</small>
                <h3>{n}</h3>
              </div>
            ))}
          </div>
          <label>
            Sales chart
            <select value={period} onChange={(e) => periodSet(e.target.value)}>
              {["Daily", "Weekly", "Monthly"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {Object.entries(days).map(([k, n]: any) => (
            <p key={k}>
              {k}{" "}
              <meter
                value={n}
                max={Math.max(...(Object.values(days) as number[]))}
              />{" "}
              {money(n)}
            </p>
          ))}
          <h3>Recent orders</h3>
          {data.slice(0, 5).map((o) => (
            <p key={o.id}>
              {o.created_at.slice(0, 10)} · {o.delivery.name} · {o.status} ·{" "}
              {money(o.total)}
            </p>
          ))}
          <h3>Inventory alerts</h3>
          {variants
            .filter((v) => v.stock <= v.low_stock)
            .map((v) => (
              <p key={v.id}>
                {v.sku} · {v.stock} remaining
              </p>
            ))}
          <h3>Best sellers</h3>
          {Object.entries(best)
            .sort((a: any, b: any) => b[1] - a[1])
            .slice(0, 10)
            .map(([k, n]: any) => (
              <p key={k}>
                {k} · {n} sold
              </p>
            ))}
        </>
      ) : tab === "Orders" ? (
        <>
          <button onClick={() => csv(data)}>Export CSV</button>
          <div className="records">
            {data.map((o) => (
              <button
                key={o.id}
                onClick={() => s({ ...o, paid: o.payments?.verified })}
              >
                {o.delivery.name} · {o.status} · {money(o.total)} · {o.id}
              </button>
            ))}
          </div>
          {sel && (
            <div className="order">
              <h3>{sel.delivery.name}</h3>
              <p>{Object.values(sel.delivery).filter(Boolean).join(" · ")}</p>
              {sel.order_items.map((i) => (
                <p key={i.id}>
                  {i.description} × {i.qty} · {money(i.price)}
                </p>
              ))}
              <p>
                {sel.payments?.method} {sel.payments?.reference}
              </p>
              {sel.payments?.proof && (
                <button
                  onClick={async () => {
                    const r = await client.storage
                      .from("payment-proofs")
                      .createSignedUrl(sel.payments.proof, 60);
                    if (r.data)
                      window.open(r.data.signedUrl, "_blank", "noopener");
                    else m("Receipt unavailable");
                  }}
                >
                  View private receipt
                </button>
              )}
              <label>
                Status
                <select
                  value={sel.status}
                  onChange={(e) => s({ ...sel, status: e.target.value })}
                >
                  {[
                    "Pending",
                    "Confirmed",
                    "Processing",
                    "Shipped",
                    "Delivered",
                    "Cancelled",
                    "Returned",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Verified payment
                <input
                  type="checkbox"
                  checked={!!sel.paid}
                  onChange={(e) => s({ ...sel, paid: e.target.checked })}
                />
              </label>
              {["notes", "shipment"].map((k) => (
                <label key={k}>
                  {k}
                  <input
                    value={sel[k]}
                    onChange={(e) => s({ ...sel, [k]: e.target.value })}
                  />
                </label>
              ))}
              <p>{sel.order_status_history.map((h) => h.status).join(" › ")}</p>
              <button
                className="btn"
                onClick={async () => {
                  const r = await client.rpc("manage_order", {
                    oid: sel.id,
                    new_status: sel.status,
                    paid: !!sel.paid,
                    note: sel.notes,
                    shipment_info: sel.shipment,
                  });
                  m(r.error?.message || "Order updated");
                  if (!r.error) {
                    s(null);
                    load();
                  }
                }}
              >
                Save order
              </button>{" "}
              <button onClick={() => window.print()}>Print</button>
            </div>
          )}
        </>
      ) : (
        <>
          <button
            onClick={() =>
              csv(
                ["Newsletter", "Messages"].includes(tab)
                  ? extra
                  : Array.from(customers.values()),
              )
            }
          >
            Export CSV
          </button>
          {(["Newsletter", "Messages"].includes(tab)
            ? extra
            : Array.from(customers.values())
          ).map((c) => (
            <details key={c.id || c.phone}>
              <summary>
                {c.name || c.email} {c.phone}
              </summary>
              <p>
                {Object.entries(c)
                  .map(([k, v]) => k + " · " + String(v))
                  .join(" / ")}
              </p>
            </details>
          ))}
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
export default function Admin({ refresh }) {
  const [user, u] = useState<any>(),
    [allowed, a] = useState(false),
    [recover, r] = useState(false),
    [msg, m] = useState(""),
    [tab, t] = useState("Overview");
  useEffect(() => {
    if (!db) return;
    const sub = db.auth.onAuthStateChange((event, s) => {
      u(s?.user || null);
      if (event === "PASSWORD_RECOVERY") r(true);
    });
    return () => sub.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let live = true;
    a(false);
    if (user)
      client.rpc("is_owner").then(({ data, error }) => {
        if (live) {
          a(data === true);
          if (error || !data) m("Owner access required");
        }
      });
    return () => {
      live = false;
    };
  }, [user]);
  if (!db)
    return (
      <main className="wrap short">
        <h1>Store administration</h1>
        <p>
          Connect Supabase to enable owner sign-in. The setup guide is included
          with the project.
        </p>
      </main>
    );
  if (!allowed || recover)
    return (
      <main className="wrap short">
        <h1>Owner sign-in</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const email = String(f.get("email")),
              password = String(f.get("password"));
            const reset =
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "reset";
            const res = recover
              ? await client.auth.updateUser({ password })
              : reset
                ? await client.auth.resetPasswordForEmail(email, {
                    redirectTo: location.origin + "/admin",
                  })
                : await client.auth.signInWithPassword({ email, password });
            m(res.error?.message || (reset ? "Check your email." : "Saved"));
            if (!res.error && recover) r(false);
          }}
        >
          {!recover && (
            <label>
              Email
              <input name="email" type="email" required />
            </label>
          )}
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={recover ? "new-password" : "current-password"}
            />
          </label>
          <button className="btn">
            {recover ? "Save new password" : "Sign in"}
          </button>{" "}
          {!recover && <button value="reset">Reset password</button>}
        </form>
        {user && (
          <button onClick={() => client.auth.signOut()}>Sign out</button>
        )}
        <p>{msg}</p>
      </main>
    );
  return (
    <main className="wrap admin">
      <div className="sectionHead">
        <h1>Store studio</h1>
        <button onClick={() => client.auth.signOut()}>Sign out</button>
      </div>
      <label>
        Workspace
        <select value={tab} onChange={(e) => t(e.target.value)}>
          {[
            "Overview",
            "Orders",
            "Customers",
            "Newsletter",
            "Messages",
            "Website",
            ...Object.keys(entities),
          ].map((k) => (
            <option key={k} value={k}>
              {k.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      {tab in entities ? (
        <Editor key={tab} table={tab} refresh={refresh} />
      ) : tab === "Website" ? (
        <Content refresh={refresh} />
      ) : (
        <Operations key={tab} tab={tab} />
      )}
    </main>
  );
}

import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const sql = (file) =>
  fs.readFile(new URL("../" + file, import.meta.url), "utf8");
test("all original views are bundled and every piece can be reversed", async () => {
  const catalog = JSON.parse(await sql("public/media/catalog.json"));
  assert.equal(catalog.length, 7);
  for (const p of catalog) {
    assert.ok(p.images.front && p.images.back);
    for (const path of Object.values(p.images))
      await fs.access(new URL("../public" + path, import.meta.url));
  }
});
test("checkout, access rules and inventory lifecycle in PostgreSQL", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await sql("tests/platform-fixture.sql"));
  for (const file of (
    await fs.readdir(new URL("../supabase/migrations/", import.meta.url))
  ).sort()) {
    await db.exec(
      (await sql("supabase/migrations/" + file)).replace(
        "create extension if not exists pgcrypto;",
        "",
      ),
    );
  }
  await db.exec(await sql("supabase/import-jeen-drafts.sql"));
  const val = async (q, args = []) => (await db.query(q, args)).rows[0];
  await db.exec("set role anon");
  assert.equal((await val("select count(*)::int n from products")).n, 0);
  await assert.rejects(db.exec("select * from orders"));
  await assert.rejects(db.exec("update products set published=true"));
  await assert.rejects(db.exec("select checkout('{}',true)"));
  await db.exec("reset role");
  const product = await val(
    "update products set price=500,published=true where slug='hoodie-black' returning id",
  );
  const v = await val(
    "update product_variants set stock=1 where product_id=$1 and size='M' and color='Black' returning id",
    [product.id],
  );
  const zone = await val(
    "insert into shipping_zones(name,fee) values('Test zone',50) returning id",
  );
  await db.exec(
    "insert into discount_codes(code,kind,value) values('TEN','percent',10)",
  );
  const owner = crypto.randomUUID();
  await db.query("insert into auth.users values($1)", [owner]);
  await db.query("insert into user_roles values($1,'owner')", [owner]);
  const p = {
    zone: zone.id,
    items: [{ id: v.id, qty: 1, price: 1 }],
    token: crypto.randomUUID(),
    method: "cod",
    delivery: {
      phone: "01000000000",
      name: "Test",
      city: "Test",
      area: "Test",
      street: "Test",
      building: "1",
    },
    code: "TEN",
    total: 1,
  };
  const run = async (p, commit) =>
    (await val("select checkout($1,$2) r", [JSON.stringify(p), commit])).r;
  assert.equal((await run(p, false)).total, 500);
  await assert.rejects(run({ ...p, method: "instapay" }, true));
  await assert.rejects(run({ ...p, code: "UNKNOWN" }, true));
  const o = await run(p, true);
  assert.equal(o.total, 500);
  assert.equal((await run(p, true)).id, o.id);
  await assert.rejects(run({ ...p, token: crypto.randomUUID() }, true));
  const stock = async () =>
    (await val("select stock from product_variants where id=$1", [v.id])).stock;
  assert.equal(await stock(), 0);
  await db.query("select set_config('app.user_id',$1,false)", [owner]);
  for (let i = 0; i < 2; i++)
    await db.query("select manage_order($1,'Cancelled',false,'','')", [o.id]);
  assert.equal(await stock(), 1);
  assert.equal((await val("select count(*)::int n from orders")).n, 1);
});

import test from "node:test";
import assert from "node:assert/strict";
import { Pool } from "pg";
import fs from "node:fs/promises";
test(
  "two independent PostgreSQL sessions competing for the last size",
  { skip: !process.env.JEEN_TEST_DATABASE_URL },
  async (t) => {
    const pool = new Pool({
      connectionString: process.env.JEEN_TEST_DATABASE_URL,
      max: 4,
    });
    t.after(() => pool.end());
    const namespace = await pool.query(
      "select current_database() as name,to_regclass('public.orders') as existing",
    );
    assert.equal(namespace.rows[0].name, "jeen_test");
    assert.equal(
      namespace.rows[0].existing,
      null,
      "use a fresh disposable test database",
    );
    const read = (file) =>
      fs.readFile(new URL("../" + file, import.meta.url), "utf8");
    await pool.query(await read("tests/platform-fixture.sql"));
    for (const file of (
      await fs.readdir(new URL("../supabase/migrations/", import.meta.url))
    ).sort())
      await pool.query(
        (await read("supabase/migrations/" + file)).replace(
          "create extension if not exists pgcrypto;",
          "",
        ),
      );
    const {
      rows: [p],
    } = await pool.query(
      "insert into products(name,slug,price,published) values('Test','test',600,true) returning id",
    );
    const {
      rows: [v],
    } = await pool.query(
      "insert into product_variants(product_id,size,color,sku,stock) values($1,'M','Black','T',1) returning id",
      [p.id],
    );
    const {
      rows: [z],
    } = await pool.query(
      "insert into shipping_zones(name,fee) values('Test',50) returning id",
    );
    const buy = () =>
      pool.query("select checkout($1,true)", [
        {
          zone: z.id,
          token: crypto.randomUUID(),
          method: "cod",
          items: [{ id: v.id, qty: 1 }],
          delivery: {
            phone: "01000000000",
            name: "Test",
            city: "Test",
            area: "Test",
            street: "Test",
            building: "1",
          },
        },
      ]);
    const results = await Promise.allSettled([buy(), buy()]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      (await pool.query("select stock from product_variants")).rows[0].stock,
      0,
    );
    assert.equal(
      (await pool.query("select count(*)::int n from orders")).rows[0].n,
      1,
    );
  },
);

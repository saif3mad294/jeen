import { createClient } from "@supabase/supabase-js";
export default async function handler(req) {
  const reply = (data, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    return reply({ error: "Checkout is not configured" }, 503);
  const db = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
  let proof;
  try {
    const body = await req.text();
    if (body.length > 2100000) return reply({ error: "File too large" }, 413);
    const { action, p } = JSON.parse(body);
    if (action === "contact") {
      const name = String(p.name || "").trim(),
        email = String(p.email || "").trim(),
        message = String(p.message || "").trim();
      if (
        !name ||
        name.length > 100 ||
        !message ||
        message.length > 3000 ||
        email.length > 254 ||
        !/^\S+@\S+\.\S+$/.test(email)
      )
        return reply({ error: "Check your contact details" }, 400);
      const { error } = await db
        .from("contact_messages")
        .insert({ name, email, message });
      return error
        ? reply({ error: "Message unavailable" }, 503)
        : reply({ ok: true });
    }
    if (action === "subscribe") {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email) || p.email.length > 254)
        throw Error("Invalid email");
      const { error } = await db
        .from("newsletter_subscribers")
        .upsert(
          { email: p.email.trim().toLowerCase() },
          { onConflict: "email", ignoreDuplicates: true },
        );
      if (error) throw Error("Subscription unavailable");
      return reply({ ok: true });
    }
    if (action === "track") {
      const { data, error } = await db
        .from("orders")
        .select("id,status,total,shipment")
        .eq("id", p.id)
        .eq("token", p.token)
        .maybeSingle();
      if (error || !data) return reply({ error: "Order not found" }, 404);
      return reply(data);
    }
    if (!["quote", "checkout"].includes(action))
      return reply({ error: "Unknown action" }, 400);
    delete p.proof;
    if (action === "checkout" && p.file) {
      const bytes = Buffer.from(p.file, "base64");
      const jpg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
      const png = bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      if ((!jpg && !png) || bytes.length > 1500000 || p.method === "cod")
        throw Error("Use a PNG or JPEG proof under 1.5 MB");
      proof = crypto.randomUUID() + (jpg ? ".jpg" : ".png");
      const { error } = await db.storage
        .from("payment-proofs")
        .upload(proof, bytes, {
          contentType: jpg ? "image/jpeg" : "image/png",
        });
      if (error) throw Error("Upload failed");
      p.proof = proof;
    }
    delete p.file;
    const { data, error } = await db.rpc("checkout", {
      p,
      commit_order: action === "checkout",
    });
    if (error) {
      if (proof) await db.storage.from("payment-proofs").remove([proof]);
      return reply(
        {
          error:
            error.message.includes("strict") || error.code === "P0002"
              ? "Select a shipping zone"
              : error.code === "P0001"
                ? error.message
                : "Check your order details",
        },
        400,
      );
    }
    if (proof) {
      const saved = await db
        .from("payments")
        .select("proof")
        .eq("order_id", data.id)
        .single();
      if (!saved.error && saved.data.proof !== proof)
        await db.storage.from("payment-proofs").remove([proof]);
    }
    return reply(data);
  } catch (e) {
    return reply(
      { error: e instanceof SyntaxError ? "Invalid request" : e.message },
      400,
    );
  }
}
export const config = {
  path: "/api/store",
  rateLimit: { windowSize: 60, windowLimit: 30, aggregateBy: ["ip"] },
};

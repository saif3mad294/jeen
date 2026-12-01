import { useState } from "react";
import { Link } from "react-router-dom";
import { api, db } from "./store";

import { socialLinks } from "./social";

export function channels(config: Record<string, string>) {
  const result: {name:string,url:string}[] = socialLinks(config);
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.contact_email || ""))
    result.push({ name: "Email", url: "mailto:" + config.contact_email });
  return result;
}
export function About({ config }) {
  return (
    <main className="brandPage">
      <div className="brandPhoto">
        <img
          src="/media/hoodie-burgundy-side.webp"
          alt="Side profile of the burgundy DNA hoodie"
        />
      </div>
      <section>
        <h1>About {config.brand}</h1>
        {config.story ? (
          <p>{config.story}</p>
        ) : (
          <>
            <p>
              {config.brand} is an Egyptian streetwear label. Our DNA collection
              pairs the helix on our hoodies with the simple lettering of our
              crewnecks.
            </p>
            <p>
              Take a closer look at the sleeves, turn to the back, or see how
              each piece sits on the model. Those details are part of the
              collection.
            </p>
          </>
        )}
        <Link className="underline" to="/shop">
          Explore the collection
        </Link>
      </section>
    </main>
  );
}
export function Contact({ config }) {
  const links = channels(config),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="brandPage contactPage">
      <section>
        <h1>Contact us</h1>
        <p>
          Questions about sizing, a piece from the collection, or an order? Get
          in touch with {config.brand}.
        </p>
        {links.length > 0 && (
          <div className="channelList">
            {links.map((l) => (
              <a className="underline" key={l.name} href={l.url}>
                {l.name}
              </a>
            ))}
          </div>
        )}
        {db ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              setBusy(true);
              setStatus("");
              try {
                await api("contact", Object.fromEntries(new FormData(form)));
                form.reset();
                setStatus("Message received. We’ll reply by email.");
              } catch {
                setStatus("Your message could not be sent. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Your name
              <input required name="name" autoComplete="name" maxLength={100} />
            </label>
            <label>
              Email address
              <input
                required
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
              />
            </label>
            <label>
              Message
              <textarea name="message" required rows={4} maxLength={3000} />
            </label>
            <button disabled={busy} className="btn">
              {busy ? "Sending…" : "Send message"}
            </button>
            <p role="status">{status}</p>
          </form>
        ) : (
          !links.length && (
            <p className="muted">
              Contact details will be available when the store opens.
            </p>
          )
        )}
      </section>
      <div className="brandPhoto">
        <img
          src="/media/hoodie-black-portrait.webp"
          alt="Detail from the black DNA hoodie campaign"
        />
      </div>
    </main>
  );
}
export function Footer({ config, links, pages, sections }) {
  const shop = [
    { name: "Home", path: "/" },
    { name: "Collection", path: "/shop" },
    ...(sections.includes("Lookbook")
      ? [{ name: "Lookbook", path: "/#lookbook" }]
      : []),
    { name: "Shopping bag", path: "/bag" },
    ...(db
      ? [
          { name: "Checkout", path: "/checkout" },
          { name: "Track order", path: "/track" },
        ]
      : []),
  ];
  const brand = [
    { name: "About " + config.brand, path: "/about" },
    { name: "Contact us", path: "/contact" },
  ];
  const seen = new Set([...shop, ...brand].map((l) => l.path));
  const extra = [
    ...links,
    ...(pages || []).map((p) => ({ name: p.title, path: "/pages/" + p.id })),
  ].filter((l) => {
    if (
      seen.has(l.path) ||
      ["/pages/contact", "/pages/about", "/admin"].includes(l.path)
    )
      return false;
    seen.add(l.path);
    return true;
  });
  function group(title, list) {
    return (
      <nav aria-label={"Footer " + title}>
        <h2>{title}</h2>
        {list.map((l) => (
          <Link key={l.path} to={l.path}>
            {l.name}
          </Link>
        ))}
        {title === "Information" &&
          channels(config)
            .filter((l) => l.name === "Email")
            .map((l) => (
              <a key={l.name} href={l.url}>
                {l.name}
              </a>
            ))}
      </nav>
    );
  }
  const social = socialLinks(config);
  return (
    <footer className="siteFooter">
      <div className="footerMain">
        <Link to="/" className="logo">
          {config.brand}
        </Link>
        {group("Shop", shop)}
        {group("Information", [...brand, ...extra])}

        {social.length > 0 && (
          <nav aria-label="Social media" className="footerSocial">
            <h2>Social media</h2>
            {social.map((l) => (
              <a key={l.name} href={l.url}>
                {l.name}
              </a>
            ))}
          </nav>
        )}
      </div>
      <div className="footerEnd">
        <small>
          © {new Date().getFullYear()} {config.brand}
        </small>
        <small>Egypt · EGP</small>
        <Link to="/admin">Store admin</Link>
      </div>
    </footer>
  );
}

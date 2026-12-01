# JEEN · Egyptian Streetwear
React, Vite, TypeScript and Tailwind storefront with a photographic catalog, owner studio, guest checkout in EGP, and private tracking. Browse the campaign on the homepage, or open /shop for the conventional catalog.

## تشغيل المشروع على ويندوز
Install Node 24, open the project folder in VS Code and run:
```sh
npm ci
npm run dev
```
Open the local address printed by Vite. Without Supabase configuration this is a read-only photographic lookbook. The seven garments and all front/back/side photos come from the supplied collection. Prices, sizes, stock and shipping charges must be supplied by the owner. The campaign uses the vintage JEEN alley portrait. The video is an interaction reference, not storefront content.

## Connect Supabase
1. Create a Supabase project. In SQL Editor run every file in supabase/migrations in lexical order, once. For local CLI migrations use a fresh Supabase project. The target already needs the standard auth, storage and API roles.
2. Run supabase/import-jeen-drafts.sql to import the supplied garments and photo paths as private drafts. Re-running this import preserves edited records. No seeded customer data or commercial terms.
3. Create an owner account through Authentication → Users, and disable public sign-ups for this admin-only setup. Copy the actual user UUID. In SQL Editor run the following, replacing the placeholder:
```sql
insert into public.user_roles(id,role) values ('YOUR-AUTH-USER-UUID','owner');
```
4. Set the authentication Site URL and allow the exact HTTPS /admin recovery URL. Use a verified SMTP provider for production password recovery. Sign in at /admin. The database checks the role for every protected operation.
5. Copy .env.example to .env.local. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (VITE_SUPABASE_ANON_KEY also works). Set VITE_SITE_URL to the canonical origin. Configure SUPABASE_SERVICE_ROLE_KEY only on the server. Never prefix that secret with VITE or commit it.
6. For local checkout and tracking, run Netlify Dev with the Netlify CLI and server environment configured. Plain Vite serves the frontend. /api/store runs as a Netlify Function and calls Supabase; no Express process is required.

## First sale
- In /admin choose products, open an imported draft and enter a positive price. Add a sale price, fit, care and fabric information if applicable.
- Open product variants and add each sellable colour and size, its unique SKU and real quantity. Publish the product from products. Catalog reads only published rows once a backend is connected.
- In product images, use front, back, side and video as media kinds. Give additional closeups unique names. All images must have rights for storefront use.
- Create a shipping zone for each governorate you serve, with its actual fee. In Website enter payment destinations for InstaPay/Vodafone Cash, configure cash on delivery and free-shipping threshold. A blank transfer destination disables that method.
- Configure the hero, navigation, section order/visibility, collections and informational pages. Campaign settings have draft, desktop/mobile campaign preview and publish actions. Other entity edits take effect on save. Navigation links accept local paths such as /pages/shipping.
- Orders show transfer references, private receipts, delivery details and status history. Only verify payments after reconciling the transfer. Cancellation and return restore inventory once. Tracking needs both the order number and the private token shown on confirmation.
- Product deletion is constrained by the order item's variant foreign key. Unpublish a historical product to archive it.

## GitHub → Netlify
1. Upload the contents of this folder to your repository root on main. Keep .env files local. GitHub Actions runs lint, type checks, tests and the build. The lockfile is included.
2. Import the repository into Netlify, select main, build with npm run build and publish dist. The provided netlify.toml configures SPA refreshes. Netlify automatically discovers netlify/functions/store.mjs. Deploy the project from source so the backend function is bundled.
3. Add the three public variables for builds; also expose VITE_SUPABASE_URL to Functions. Make SUPABASE_SERVICE_ROLE_KEY available to Functions only. A change to a frontend variable requires a rebuild. Configure pull-request deploy previews with a separate staging Supabase project and secrets.
4. Check the home, product, /admin and /track routes by direct navigation. Run one full staging sale using your real configuration, review the transfer evidence, change status and check stock restoration. Keep a separate staging project for test orders.
5. The build writes product-specific social metadata, structured data, canonicals and a sitemap when VITE_SITE_URL is set, reading published products at build time. Rebuild after publishing catalog changes to update social previews. The storefront itself reads live catalog data.

## Cloudflare domain
First test the Netlify subdomain. Add your purchased root and www domains in Netlify Domain Management and select one primary domain. Add the zone in Cloudflare, verify imported records (especially email), then set the registrar nameservers to the pair assigned by Cloudflare. Use the exact apex target and www CNAME shown by Netlify for this site. Leave both records DNS-only while Netlify verifies DNS and provisions HTTPS. Test both hosts, the canonical redirect, TLS, and a direct product URL. Keep redirects under one provider. If enabling a compatible Cloudflare proxy later, verify origin TLS first, select Full (strict), and bypass caching for /api/*, /admin*, /bag, /checkout, /confirmation/* and /track. Avoid Flexible SSL. No Cloudflare configuration is required on the Netlify subdomain.

## Operations and costs
Original WebP photos ship with static assets; new uploads use Supabase Storage. Monitor Netlify deploy, traffic and function usage, plus database size, storage and cached/uncached egress in Supabase. Free projects may pause after inactivity. Schedule offsite database exports and independent object backups, and rehearse a restore. Choose a paid tier before storage, traffic, functions or availability requirements exceed the selected plan. Custom domains are separate. Current provider references:

- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/backups
- https://www.netlify.com/pricing/
- https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/
- https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/

## Checks
```sh
npm run lint
npm test
npm run build
```
Tests execute the migration SQL in embedded PostgreSQL with local auth/storage schema fixtures. They check private draft visibility, denied customer data access, backend-only order creation, server pricing, invalid discounts, incorrect payment method, retry safety, stock bounds and one-time restocking. A separate test uses two concurrent PostgreSQL connections on a fresh disposable database named jeen_test via JEEN_TEST_DATABASE_URL. CI provisions this database automatically. Host-specific storage delivery, real authentication email, live Netlify rate limiting, financial transfer verification and a production purchase are outside this local test. Manual transfers always require owner review.

Configure Facebook, Instagram, WhatsApp and the contact email in Website. Contact messages are visible to the owner in Messages after deploying the migrations and Netlify function.

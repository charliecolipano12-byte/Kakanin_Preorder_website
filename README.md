# Ate My's Kakanin

Ate My's Kakanin is a pre-order website for a homemade Filipino rice cake (kakanin) business in Calinan, Davao City. Customers browse kakanin varieties, build bulk tray orders (1 to 3 varieties per tray), check out with a preferred pickup date and time, pay on pickup, and track their orders by reference ID. All orders require a customer account.

## Features

**Customer side**
- **Menu** – browse all kakanin varieties with photos, descriptions, allergens, and availability.
- **Tray builder** – pick a tray size (30 / 50 / 100 pcs) and 1–3 varieties; pieces auto-split across varieties.
- **Cart & checkout** – enter name, phone, pickup date/time, and notes. Pickup requires at least 1 day of lead time.
- **Order tracking** – look up an order by its reference ID (e.g. AMK-20261113-001).
- **Customer account** – sign up or log in with a Philippine mobile number; orders are saved to your account.

**Owner admin** (under `/admin`, separate HTML pages)
- **Overview** – dashboard stats, pending orders, upcoming pickups, revenue.
- **Orders** – confirm, mark ready, complete, or cancel orders; view order detail.
- **Kakanin Products** – add, edit, and delete varieties; toggle Available / Seasonal flags.
- **Customers** – view customer list, order counts, lifetime spend, favorite varieties.
- **Store Settings** – tray sizes & prices, GCash details, pickup location/hours; load or clear sample data for testing.
- **Sample data** – one-click load of 12 sample orders and 5 customers; clear removes only sample records.

## Tech stack

- Plain JavaScript (ES modules), no framework on the frontend.
- **Vite** dev server and production build (`vite.config.js`).
- **Tailwind CSS v4** via `@tailwindcss/vite`.
- **localStorage** for all data (products, orders, customers, settings, cart, session).
- Admin portal is plain HTML/CSS/JS in `/admin` (multi-page: `index.html`, `orders.html`, `products.html`, `customers.html`, `settings.html`).

## Setup and run

```bash
npm install        # install dependencies (Vite, Tailwind)
npm run dev        # dev server at http://localhost:3000
npm run build      # production build to dist/
npm run preview    # preview the production build
```

## Owner demo login

The owner account is created with the backend script bin/create-owner.php; there are no default accounts.

## Important limits

- **All data lives in the browser's `localStorage`** – data is per-browser and not shared between devices or users.
- **The admin login guard is client-side only** and is not real security; once a backend exists, the server must enforce the owner role on every admin route.
- This is a school project prototype until a backend is added.

## Images still needed

Five varieties have no photo (`photoUrl: ""`) in `src/lib/storage.js`. Add JPG files to `/public/images/` and update the `photoUrl` field on these lines:

| Variety | Line | Suggested file |
|---------|------|----------------|
| Pichi-Pichi | 21 | `/images/pichi-pichi.jpg` |
| Sapin-Sapin | 51 | `/images/sapin-sapin.jpg` |
| Tikoy | 61 | `/images/tikoy.jpg` |
| Maja Blanca | 91 | `/images/maja-blanca.jpg` |
| Cassava Flan | 101 | `/images/cassava-flan.jpg` |

## Project structure

```
ate-mys-kakanin/
├── src/
│   ├── index.html            # customer entry point
│   ├── index.css             # global + Tailwind styles
│   ├── vite.config.js
│   ├── lib/                  # state.js, storage.js, icons.js
│   ├── views/client/         # landing, menu, cart, checkout, confirmation, trackOrder, auth
│   └── views/shared/         # navbar, footer, lightbox, trayBuilderModal, toast
├── admin/                    # owner portal (plain HTML/CSS/JS)
│   ├── index.html            # Overview
│   ├── orders.html
│   ├── products.html
│   ├── customers.html
│   ├── settings.html
│   ├── css/admin.css
│   ├── js/*.js               # shell, data, boot-*, feature modules
│   └── vendor/lucide.min.js
├── package.json
└── README.md
```

## Setup notes

- `FACEBOOK_URL` in `src/views/shared/footer.js:10` is a placeholder (`https://www.facebook.com/`) and must be set to the real page.
- The footer text "School Project Prototype" was removed from the page and is documented here instead.
"# Kakanin_Preorder_website" 

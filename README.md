# Ate My's Kakanin

Ate My's Kakanin is a pre-order website for a homemade Filipino rice cake (kakanin) business in Calinan, Davao City. Customers browse kakanin varieties, build bulk tray orders (1 to 3 varieties per tray), check out with a preferred pickup/delivery date and time, pay on pickup or on delivery, and track their orders by reference ID. All orders require a customer account.

## Features

**Customer side**
- **Menu** – browse all kakanin varieties with photos, descriptions, allergens, and availability.
- **Tray builder** – pick a tray size (30 / 50 / 100 pcs) and 1–3 varieties; pieces auto-split across varieties.
- **Cart & checkout** – choose pickup or delivery (Calinan District barangays only), enter name, phone, date/time, and notes. Pickup/delivery requires at least 1 day of lead time.
- **Order tracking** – look up an order by its reference ID (e.g. AMK-20261113-001).
- **Customer account** – sign up or log in with a Philippine mobile number; orders are saved to your account.

**Owner admin** (under `/admin`, separate HTML pages)
- **Overview** – dashboard stats, pending orders, upcoming pickups/deliveries, revenue.
- **Orders** – confirm, mark ready, complete, or cancel orders; view order detail with fulfillment type.
- **Kakanin Products** – add, edit, and delete varieties; toggle Available / Seasonal flags.
- **Customers** – view customer list, order counts, lifetime spend, favorite varieties.
- **Store Settings** – tray sizes & prices, GCash details, pickup location/hours, delivery settings (enabled, fee, barangay list, note); load or clear sample data for testing.
- **Sample data** – one-click load of 12 sample orders and 5 customers; clear removes only sample records.

## Tech stack

- Plain JavaScript (ES modules), no framework on the frontend.
- **Vite** dev server and production build (`vite.config.js`).
- **Tailwind CSS v4** via `@tailwindcss/vite`.
- **localStorage** for client-side state; all persistent data (products, orders, customers, settings) comes from the PHP REST API.
- Admin portal is plain HTML/CSS/JS in `/admin` (multi-page: `index.html`, `orders.html`, `products.html`, `customers.html`, `settings.html`).
- **PHP REST API** backend (using XAMPP/Apache/MariaDB) handles data persistence, authentication, audit logging, and email notifications. The backend repository is at [https://github.com/charliecolipano12-byte/kakanin-api.git](https://github.com/charliecolipano12-byte/kakanin-api.git).

## Setup and run

### Frontend (Vite)
```bash
npm install        # install dependencies (Vite, Tailwind)
npm run dev        # dev server at http://localhost:5173
npm run build      # production build to dist/
```

### Backend (PHP API)
1. Copy the `kakanin-api` folder to your PHP server root (e.g., `C:/xampp/htdocs/kakanin-api`).
2. Create a MariaDB database named `kakanin`.
3. Import `schema.sql` and `seed.sql` into the database.
4. Copy `.env.example` to `.env` and configure your database credentials and SMTP settings.
5. Create an owner account using `php bin/create-owner.php`.

6. The backend API repository is at [https://github.com/charliecolipano12-byte/kakanin-api.git](https://github.com/charliecolipano12-byte/kakanin-api.git).

## Customer Emails & Verification
- New customers receive a verification email upon signup.
- Order confirmation and status updates (Confirmed, Ready, Cancelled) are sent via email to verified customers.
- Verification links expire after 24 hours.

## Delivery & Fees
- Delivery can be enabled/disabled in Admin Settings.
- Delivery is limited to a whitelist of barangays in Calinan District.
- A flat delivery fee is applied to the order total when Delivery is selected.

## Owner demo login

The owner account is created with the backend script `bin/create-owner.php`; there are no default accounts.

## Important notes
- **Audit Logging** – Every order, status change, and setting update is recorded in an append-only audit log with a cryptographic hash chain.
- **Rate Limiting** – Signup and email verification attempts are rate-limited to prevent abuse.
- This is a school project for CC104 - Integrative Programming.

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

# KinoBilet backend

The public GitHub Pages site is static and cannot safely hold sessions, prevent two customers from taking the same seat, or keep payment secrets. This API adds a PostgreSQL-backed starting point for accounts, cinema schedules, reservations, tickets, refund requests and staff QR redemption.

## Run locally

1. Install Node.js 20+ and PostgreSQL 15+.
2. Create a database and copy `.env.example` to `.env`; fill in `DATABASE_URL`, a random `JWT_SECRET`, and `OPENAI_API_KEY` if you want the AI assistant enabled.
3. Run `npm install`, `npm test`, then `npm start` from this folder. The API creates its tables on startup.
4. Add current cinemas, films, halls, seat codes and showtimes to the database. Do not insert invented prices into production.

## API

- `POST /api/auth/register` (unique username/email; passphrase is at least 12 characters, at most 72 UTF-8 bytes and not on the common-password blocklist; salted password hash), `POST /api/auth/login` (username or email), `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/cities`, `GET /api/cinemas?city=astana`, `GET /api/showtimes?cinema=<id>&from=<ISO>&to=<ISO>`
- `POST /api/reservations` (signed-in customer; server checks seat availability and limits each account to five seats per showing in a DB transaction)
- `DELETE /api/reservations/:id` (cancel unpaid order and release its seats)
- `GET /api/tickets`, `POST /api/refunds/:ticketCode`
- `POST /api/staff/tickets/:code/redeem` (staff bearer key)
- `POST /api/assistant` (contextual KinoBilet chat with optional PNG/JPG/WEBP screenshot; requires a private `OPENAI_API_KEY` and is rate-limited)
- `POST /api/payments/:reservationId/start` (closed until Halyk merchant credentials and the provider adapter are configured)

Reservations stay pending until explicitly cancelled or paid; they have no ten-minute countdown. Tickets remain in the signed-in account's viewing history, including whether the cinema redeemed the QR code. A production operator needs an explicit policy for abandoned reservations before opening sales.

## Production dependencies still required

- A deployed API host, PostgreSQL database, domain, TLS, backups, monitoring and secrets set in the host's environment. For cookie login, publish the frontend and API on the same custom site domain (for example, `kino.example` and `api.kino.example`). Never put `.env` or provider secrets in GitHub Pages or browser code.
- Authoritative showtime/seat feeds and permission from each cinema. A public catalogue API describes Kazakhstan showtimes for Kinopark, but it does not reserve seats or guarantee feeds for all cinema chains; verify data terms and completeness before using it. The current public site has a dated sample schedule and cannot safely claim live availability.
- A merchant account and approved Halyk ePay integration. Halyk offers payment pages/widgets and API; its direct card API documentation requires PCI DSS certification. Keep payment completion server-verified via provider callback/status API; never mint a paid ticket from a browser click. The payment endpoint intentionally remains disabled until this integration is implemented and certified.
- Email/SMS provider credentials and templates before delivering tickets or one-time login links.
- Refund and ticket-checking policies agreed with the cinema partners.

With no API URL configured, the front end supports separate local demo accounts using salted PBKDF2 password hashes, account-scoped ticket history, and a five-seat-per-showing cap in that browser only. Demo card fields are formatted and validated locally (Luhn number, three digit CVV, unexpired expiry within ten years, and letter-only cardholder name); card data is not stored or sent. When an API URL is configured, account records and sessions are stored server-side and ticket queries are restricted by user ID. Local demo accounts do not sync to other devices. No real payment is claimed or simulated by this API.

## Admin reporting and account history

Set `ADMIN_EMAIL` in the API host environment. The matching account receives the admin role when it registers; for an existing account, restart after setting `ADMIN_EMAIL` and run `UPDATE users SET role='admin' WHERE lower(email)=lower('<admin email>');` in PostgreSQL. Do not expose this value or database credentials in browser files. Admin-only endpoints provide an Almaty-timezone daily report, customer search, daily order export data, and pending refund requests and demo refund review. Demo ticket records are stored per signed-in user in PostgreSQL but are counted separately from real paid tickets and revenue. The browser only displays the admin panel when the signed-in account's server role is `admin`.

The GitHub Pages configuration in `config.js` currently has an empty `apiBase`. Until a backend host and PostgreSQL database are deployed and configured there, registrations and tickets remain browser-local and the server-backed admin panel is unavailable. Demo card entry does not charge money and must not be counted as a real sale.

## One-click Render setup for the protected admin panel

The repository root has `render.yaml`. In Render, create a **Blueprint** from `nazerkekhalyk/project` on branch `main` and supply `ADMIN_EMAIL` when prompted. Render builds the API and serves the site from the same origin, so its login cookie stays first-party. After deployment, open the Render URL, register using that exact email and choose your own password; the server assigns the admin role to that email. Sign in and use **Әкімші панелі**.

This Blueprint selects Render's free web and database plans for a short classroom preview. Render states that free Postgres expires after 30 days; upgrade the database before then if the records must remain available. The public GitHub Pages URL remains the local-only version; use the Render URL for protected accounts and admin records. Keep `DATABASE_URL` and `JWT_SECRET` in Render's environment, never in the repository.


## AI assistant setup

The GitHub Pages build is static, so it cannot call the AI provider safely on its own. Create the Render Blueprint in the repository root and set `OPENAI_API_KEY` in Render's private environment settings. Never put that key in `config.js`, the browser, GitHub, or chat. Render serves the app and API from one origin; use the Render URL to try the assistant. Without a key, the API returns a clear not-configured message. The assistant sends the user's submitted message and optional screenshot to the OpenAI Responses API and does not store the request in the app database. API usage can incur charges on the OpenAI account.

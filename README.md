# KinoBilet

KinoBilet is a Kazakh-language cinema booking learning project by Халық Назерке (АЖ-45).

## Current public version

GitHub Pages runs a front-end demonstration. Schedule data is a manually assembled snapshot dated 3 December 2026. Seat selection, student eligibility notice, payment screen, ticket view and QR are simulated in this browser; it does not reserve seats with a cinema or charge money. This limitation is shown in the UI.

## API foundation

The `backend/` folder contains a Node.js + PostgreSQL API foundation for real accounts, shared reservations, ticket storage, refund requests and staff QR redemption. See [backend/README.md](backend/README.md) for setup and the integrations that must be supplied before using it with customers.

## Repository deployment

The static front end is served from the repository root on GitHub Pages. `config.js` may contain a public API base URL only after the backend is deployed; it must never contain payment secrets. The API must be hosted separately, since GitHub Pages cannot run server code.

### Local admin report for the classroom preview

On the GitHub Pages version, click **Әкімші панелі** and enter `admin` / `admin123`. This view summarizes tickets and accounts stored in that browser only; it does not expose names or email addresses. The password is visible in the public frontend code and is not a secure production credential. For a shared, protected database admin, use the Render Blueprint and a server account with the admin role described in `backend/README.md`.

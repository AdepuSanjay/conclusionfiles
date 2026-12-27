# Conclusion Files

A course storefront and learning platform with a React/Vite client, Express API, MongoDB persistence, cookie-based authentication, Cloudinary private media, manual UPI payment review, and support inbox.

## Project layout

```text
client/
  src/                 React routes, context, components, and responsive styles
  .env.example
  package.json
server/
  src/                 Express API, Mongoose models, auth, and storage utilities
  .env.example
  package.json
.gitignore
README.md
```

## Requirements

- Node.js 20 or later and npm
- MongoDB (local or Atlas; Atlas transactions are used when approving payments)
- Cloudinary account with authenticated delivery enabled
- A UPI ID and payee name for manual collection

## Setup

1. Install dependencies from the repository root:

   ```sh
   npm install --prefix server
   npm install --prefix client
   ```

2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, a long random `JWT_SECRET`, Cloudinary credentials, UPI details, and admin bootstrap values. Copy `client/.env.example` to `client/.env` if the API is not at `http://localhost:4000/api`.

3. Configure Cloudinary authenticated/private delivery for payment proofs, support attachments, and lesson uploads. Course-level video URLs are stored server-side and proxied only through an enrollment-checked endpoint; thumbnails are public storefront images.

4. Set `UPI_ID` and `UPI_PAYEE_NAME` to the account that should receive payments. The checkout creates a `upi://pay` link and QR code. There is no payment gateway; an administrator must verify each transaction manually.

5. Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. On API startup, that account is created or the matching account is promoted to admin. The configured password is applied only when creating the account; change an existing admin password through an account-management process before production (no public password-reset flow is included).

6. Start the server and client in separate terminals:

   ```sh
   npm run dev --prefix server
   npm run dev --prefix client
   ```

   Open the Vite URL, normally `http://localhost:5173`. The API listens on `http://localhost:4000` by default.

## Operational notes

- Only published courses are visible in the storefront. Admin course creation asks for a title, description, Cloudinary video URL, a separate Cloudinary image thumbnail URL, and typed category; categories are created automatically. Do not use a frame URL derived from the video as its thumbnail. New courses are drafts with a zero price. Edit a course to set its price before publishing; the API rejects publishing a zero-price course.
- Storefront pages expose only course thumbnails. Course video streams are available through an authenticated, byte-range endpoint only to enrolled users (created on admin payment approval) and administrators.
- User sessions use an HTTP-only cookie. Set `NODE_ENV=production`, HTTPS, and `CLIENT_URL` to the exact production frontend origin before deployment.
- Approval updates the pending order and creates enrollment within a MongoDB transaction. Use a replica set (MongoDB Atlas provides this) in production.
- Private files are served through owner/admin-checked API routes and short-lived Cloudinary private download URLs. Never put secrets in `client/.env`; Vite variables are public.
- Configure Cloudinary upload and delivery limits appropriate for your account. Course video uploads are capped at 120 MB; payment proofs and support attachments at 5 MB each.
- Default categories are seeded only when there are no existing categories and no courses.

## Verification

```sh
npm run build --prefix client
node --check server/src/app.js
node --check server/src/index.js
```

The full payment and enrollment workflow requires a reachable MongoDB instance and working Cloudinary credentials. Use the seeded admin to review a test payment before enabling real UPI payments.
# conclusionfiles

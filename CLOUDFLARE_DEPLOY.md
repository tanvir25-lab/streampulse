# Deploying AetherStream Live TV to Cloudflare Pages

This project is pre-configured for **Cloudflare Pages** (static Vite frontend + serverless **Pages Functions** in `/functions/` + **Cloudflare D1** database).

## Option 1: Deploy via Cloudflare Dashboard (Git Integration)
1. Push this repository to GitHub or GitLab.
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Configure the build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Create a D1 database under **Storage & Databases → D1 SQL Database → Create** (for example, `aetherstream-db`).
5. In your Pages project, go to **Settings → Bindings → Add → D1 database**:
   - **Variable name**: `DB`
   - **D1 database**: select `aetherstream-db`
6. (Optional) Under **Settings → Environment Variables**, add:
   - `SESSION_SECRET`: a random 32+ character string for signing admin tokens
   - `ADMIN_PASSCODE`: optional override passcode (or leave unset to use the built-in first-run setup screen at `/admin`)
7. Trigger a deployment. The database tables and default public channels auto-initialize on the first request.

## Option 2: Deploy via Wrangler CLI
```bash
npm install
npm run build
npx wrangler d1 create aetherstream-db
# Paste the returned database_id into wrangler.toml
npx wrangler pages deploy dist
```

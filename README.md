# Sky Brand

**Shop. Learn. Build. Grow.** One platform with two sides:

- **US — the Sky Brand marketplace:** 100+ categories, deals, B2B bulk orders, education, partner programs.
- **YOU — the Business Engine:** a visual wizard turns an idea into a registered brand with a live storefront, then a
  back office runs products, orders, suppliers, documents, meetings with the Sky team and growth tools.
  Every new entrepreneur gets **3 months free**.

Built with Next.js 16, React 19, Tailwind CSS 4 and MySQL (the existing `mvogms` schema), ready to wrap as an Android/iOS app with Capacitor.

---

## 1. Run it locally

You need **Node.js 20.9+** and **MySQL 8 or MariaDB 10.6+** (XAMPP/WAMP/MAMP are fine).

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local`: set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` and a long random `SESSION_SECRET`.

**Database** — either use your existing `mvogms` database, or create a new one and import the original dump first:

```bash
mysql -u root -p -e "CREATE DATABASE skybrand CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql -u root -p skybrand < db/original/mvogms_db.sql      # if it stops on a cart_list foreign key, run: SET FOREIGN_KEY_CHECKS=0; before the import
npm run db:migrate                                          # adds the app's tables/columns + reference data (demo data only with SEED_DEMO=1)
```

Then:

```bash
npm run dev        # http://localhost:3000
```

### Demo logins (from `db/seeds`)
| Role | Where | Email | Password |
|---|---|---|---|
| Entrepreneur (Halo Decor) | `/login` → Business account | meera@halodecor.in | demo1234 |
| Shopper | `/login` | rhea.khanna@example.in | demo1234 |
| Sky staff | `/admin/login` | admin@skybrand.in | admin1234 |

Change or delete these before going live (Admin → Settings / the `db/seeds/002_*` and `004_*` files).

## 2. Where things are

| You want to change… | Look in |
|---|---|
| A page | `src/app/...` (the folder path is the URL) |
| What a page loads from MySQL | `src/features/<feature>/queries.ts` |
| What a form does when submitted | `src/features/<feature>/actions.ts` |
| Colours, fonts, spacing | `src/app/globals.css` + `docs/DESIGN.md` |
| An image or video | replace the file in `public/media/...` (paths listed in `src/lib/media.ts`) |
| The database structure | add `db/migrations/0NN_name.sql`, then `npm run db:migrate` |

Developer docs: **`CLAUDE.md`** (start here) → `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DESIGN.md`, `docs/MEDIA.md`, `docs/modules/*.md`.

If you come from PHP: `queries.ts` is your model file, `actions.ts` is your `if ($_POST)` handler, and pages are templates.
SQL is plain SQL with `?` placeholders (`src/lib/db.ts`), just like PDO.

## 3. Optional integrations

| Feature | Set in `.env.local` | Without it |
|---|---|---|
| Google sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (redirect URI: `APP_URL/api/auth/google/callback`) | Button explains it isn't configured |
| Online payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Cash on Delivery only |
| AI image/video generation | `GEMINI_API_KEY` (billing enabled) or `OPENAI_API_KEY` → `npm run media:generate` | Stock media in `public/media` is used |

## 4. Deploy

Any Node host with MySQL access (VPS, Railway, Render, a cPanel Node app):

```bash
npm ci
npm run db:migrate
npm run build
npm start          # port 3000; put Nginx/Apache in front with HTTPS
```

User uploads are saved under `UPLOAD_DIR` (default `./storage/uploads`) — keep that folder on persistent disk and back it up.

## 5. Mobile app (Capacitor)

The app loads your live site, so it always has every feature.

```bash
# after the site is deployed at https://your-domain
CAP_SERVER_URL=https://your-domain npx cap add android
CAP_SERVER_URL=https://your-domain npm run cap:sync
npx cap open android        # build/sign in Android Studio (ios: npx cap add ios && npx cap open ios on a Mac)
```

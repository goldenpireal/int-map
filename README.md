# int map — Supabase + Cloudflare Pages Version

This folder is the Django-free migration of `int map`, keeping the exact same castle UI, interactive map viewer, live search, soft-navigating background music, community builder (links only, no PDFs), and admin review chamber.

Your original Django project in the parent folder is completely untouched.

## Structure

```
supabase_app/
├── supabase/
│   ├── schema.sql                         # Tables, constraints, RLS, admins, RPC functions
│   ├── seed.sql                           # 3 sample approved roadmaps (from seed_demo.py)
│   └── functions/
│       └── submit-roadmap/
│           └── index.ts                   # Edge Function: honeypot, rate limit (5/hr/IP), validation
└── web/                                   # Deploy THIS folder to Cloudflare Pages
    ├── _redirects                         # Keeps /roadmaps/<slug>/ and /preview/<id>/ URLs
    ├── _headers                           # Security & caching headers
    ├── index.html                         # Home
    ├── roadmaps/index.html                # Browse & search (paginated, 12/page)
    ├── roadmap.html                       # Map viewer + admin preview
    ├── contribute/index.html              # Submission builder (links only)
    ├── contribute/thanks/index.html       # Thank-you page
    ├── admin/index.html                   # Review chamber (castle theme)
    ├── css/                               # site.css & admin.css
    ├── img/logo.png
    ├── music/calm.mp3                     # Existing track copied from media/music/ (4.28 MB)
    └── js/                                # Zero-dependency vanilla JS
        └── config.js                      # <-- Fill in your Supabase URL & anon key here
```

## Setup Steps

### 1. Create the Supabase project & database
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste `supabase/schema.sql`, and run it.
3. *(Optional)* Run `supabase/seed.sql` to add the 3 sample approved roadmaps.

### 2. Create your admin / steward user
1. Go to **Authentication → Sign In / Providers** and **disable "Allow new users to sign up"** (so strangers cannot register).
2. Go to **Authentication → Users → Add user → Create new user** with your email and password. Copy the new user's **UUID**.
3. Run this in the **SQL Editor**:
   ```sql
   insert into public.admins (user_id) values ('PASTE-YOUR-USER-UUID-HERE');
   ```

### 3. Deploy the `submit-roadmap` Edge Function
Using the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
cd supabase_app
supabase login
supabase link --project-ref wnarwhpgleypiemcdzoh
supabase functions deploy submit-roadmap --no-verify-jwt --use-api --project-ref wnarwhpgleypiemcdzoh
```

*(Optional, recommended after deploying Cloudflare Pages)* Restrict CORS to your live site:
```bash
supabase secrets set ALLOWED_ORIGINS="https://your-site.pages.dev"
```

### 4. Configure `web/js/config.js`
From **Supabase Dashboard → Project Settings → API**, copy your **Project URL** and **anon public key** into `supabase_app/web/js/config.js`:

```js
window.ROADKEEP_CONFIG = {
  SITE_NAME: "int map",
  SUPABASE_URL: "https://YOUR_PROJECT_REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
  MUSIC_TRACKS: [
    { title: "calm", src: "/music/calm.mp3" },
  ],
};
```

To add 2–3 background music tracks: drop the `.mp3` files (each under 25 MB) into `web/music/` and add them to `MUSIC_TRACKS` in `web/js/config.js`. Set `MUSIC_TRACKS: []` to hide the music button.

### 5. Deploy `web/` to Cloudflare Pages
1. Push this repo to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Configure:
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `web`
4. Deploy. All URLs (`/`, `/roadmaps/`, `/roadmaps/<slug>/`, `/contribute/`, `/contribute/thanks/`, `/preview/<id>/`, `/admin/`) will work immediately.

## Security Summary
- **RLS enabled on every table** (`admins`, `roadmaps`, `checkpoints`, `resources`, `submission_attempts`).
- Anonymous visitors have **no direct table access** — they can only call public read RPCs (`get_home_roadmaps`, `list_roadmaps`, `search_roadmaps`, `get_roadmap_by_slug`) that return `status = 'approved'` rows and omit `submitter_email` and `admin_notes`.
- Public submissions must pass through the `submit-roadmap` Edge Function (honeypot + hashed IP rate limit of 5/hour + strict field/URL validation) before calling the `service_role`-only `submit_roadmap` RPC.
- Admin access checks membership in `public.admins`, not just being logged in.
- All dynamic text is rendered with `textContent` / DOM creation (never `innerHTML`), preserving Django's XSS protection.

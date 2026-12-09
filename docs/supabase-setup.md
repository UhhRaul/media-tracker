# Turning on sync (one-time Supabase setup)

About 10 minutes, all in the browser. Free plan is enough.

## 1. Create the project

1. Go to **supabase.com** → **Start your project** → sign up (GitHub sign-in is easiest).
2. **New project**. Name: `wormhole`. Set a strong **database password** and save it in your password manager
   (you won't need it day to day). Region: the one closest to you. Plan: **Free**. Click **Create new project**
   and wait about a minute.

## 2. Create the tables

1. Left sidebar → **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this repo, copy **all** of it, paste it in, click **Run**.
   You should see "Success. No rows returned". (Running it again later is safe.)
3. Optional check: left sidebar → **Table Editor** shows `items` and `entries`, each with a "RLS enabled" badge.

## 3. Email sign-in

1. Left sidebar → **Authentication** → **Sign In / Providers**: make sure **Email** is enabled.
2. **Authentication** → **URL Configuration**:
   - **Site URL**: `https://media-tracker-umber.vercel.app`
   - **Redirect URLs** → Add: `https://media-tracker-umber.vercel.app/**` and `http://localhost:5173/**`
3. (Optional, later.) The email only has a link, and the link signs in only the browser that asked for it.
   A 6-digit code in the email would also let an installed home-screen app sign in, but Supabase only allows
   editing email templates after you connect your own mail server (Authentication → Emails → Set up SMTP; a
   Gmail app password or a free Resend account works). Then add to the **Magic link or OTP** template body:
   ```
   <p>Or type this code in Wormhole: <strong>{{ .Token }}</strong></p>
   ```
   The app already has the box to type it in.
4. After you've signed in once from the site (step 5), lock the door: **Authentication** → **Sign In / Providers**
   → turn **off** "Allow new users to sign up". Your account keeps working; nobody else can make one on your project.

Free-plan email is limited (a few sign-in emails per hour). That's plenty for one person; if you hit it, wait an hour.

## 4. Give the website the project's address and public key

1. Copy two values (they're in different places in the dashboard):
   - the **Project URL**: left sidebar → **Integrations** → **Data API**. It may be shown as
     `https://xxxx.supabase.co/rest/v1/`; use it **without** the `/rest/v1/` ending.
   - the **publishable** key (`sb_publishable_…`): **Project Settings** → **API Keys**
     (older projects call it the **anon public** key).
   **Never** use the `secret` / `service_role` key in the website.
2. Vercel → your `media-tracker` project → **Settings** → **Environment Variables** → add both, for all environments:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = the publishable key
3. **Deployments** → newest → **⋯** → **Redeploy** (these are read when the site is built).
4. For running it on the PC: in the project folder create a file named `.env.local` with the same two lines
   (see `.env.example`). It's ignored by git.

These two values are designed to be public: the key can't read anything without a signed-in session, and the
security rules in `schema.sql` only ever return your own rows.

## 5. Sign in

On each device: Wormhole → **Import / Export** → **Sync across devices** → your email → **Email me a sign-in link**.
Open the link in that same browser (or type the code, if you set that up). The first device uploads its library; every next
device merges its own library in (nothing is replaced). Export a backup on each device before its first sign-in.

## Mark your account as the owner (shows Search setup)

The **Search setup** card (which databases are connected and where the keys go) only shows for the owner. The keys themselves live in Vercel and never reach any browser, so other people can't see or change them either way; this just keeps the setup card out of their way.

1. Sign in on the site once so your account exists.
2. Supabase → **SQL Editor** → run (put your email in):
   ```sql
   update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"wormhole_owner": true}'
   where email = 'you@example.com';
   ```
3. On the site: **Sign out**, then sign in again (the owner mark arrives with a fresh sign-in).

Only the database can set this flag; users can't give it to themselves.

## Letting other people use it

Each person signs in with their own email and gets their own private library (row-level security keeps every account's rows to itself). For that, **Allow new users to sign up** must be on (Authentication → Sign In / Providers). Supabase's built-in email limits stop sign-in spam, and the lookup proxy (`/api`) allows each visitor 120 lookups a minute.

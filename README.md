# Wormhole

Wormhole is a dark-mode personal tracker for movies, TV, books, comics, games and podcasts, with Beli-style head-to-head rankings, stats, and a timeline. Data is stored in your browser; use **Import / Export** to back it up.

## Put it online (no installs needed)

**1. Upload the code to GitHub**
1. On github.com click **+ → New repository**. Name it `media-tracker`, choose **Private**, leave every "Add…" box unchecked, click **Create repository**.
2. On the empty repo page, click the **uploading an existing file** link.
3. In File Explorer, open the folder that contains `package.json`. Press **Ctrl+A** to select everything (including `.gitignore`, `.env.example`, and the `api`, `src`, `scripts`, `public` folders) and drag it all onto the GitHub page. Don't include a `node_modules` folder if you have one.
4. Wait for the uploads to finish, then click **Commit changes**.

**2. Deploy on Vercel**
1. Go to vercel.com → **Sign Up** → **Continue with GitHub** (the free Hobby plan is fine).
2. Click **Add New… → Project**. Find `media-tracker` and click **Import**. (If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to that repo.)
3. Leave the settings as detected (Framework: Vite). Open **Environment Variables** and add any keys you have: `TMDB_TOKEN`, `RAWG_API_KEY`, `COMICVINE_API_KEY`. You can skip them and add them later.
4. Click **Deploy**. After a minute you get a link like `media-tracker-xxxx.vercel.app`. Open it on your phone and use **Share → Add to Home Screen**.

Adding or changing keys later: Vercel project → **Settings → Environment Variables**, then **Deployments → ⋯ → Redeploy**.
Updating the code later: upload the changed files to the GitHub repo the same way; Vercel redeploys automatically.

**Moving your library over:** each website keeps its own copy of your data. In the old copy, use **Import / Export → Export JSON backup** (or Copy JSON), then on the new site use **Restore from backup**.

## Run it on your computer (optional)

1. Install [Node.js LTS](https://nodejs.org) if you haven't.
2. Unzip this folder, then in Git Bash:
   ```bash
   cd ~/Downloads/media-tracker   # wherever you unzipped it
   npm install                    # first time only
   npm run dev
   ```
3. Open http://localhost:5173 in your browser. Press `Ctrl+C` in Git Bash to stop it.

## Turn on online search (covers, years, episode titles)

Books (Open Library) and podcasts (iTunes) work with no setup. Movies/TV, games and comics need free keys:

| Source | What it fills | Get a key |
|---|---|---|
| TMDB | Movies & TV: posters, year, network, seasons, ended status, episode titles | https://www.themoviedb.org/settings/api (copy the **API Read Access Token**) |
| RAWG | Games: cover art, year, platforms | https://rawg.io/apidocs |
| Comic Vine | Comics: covers, publisher, issue count, issue titles | https://comicvine.gamespot.com/api/ |

1. In the project folder, copy `.env.example` to a new file called `.env.local` (in Git Bash: `cp .env.example .env.local`).
2. Open `.env.local` in Notepad and paste each key after its `=` sign. Save.
3. Stop the app (`Ctrl+C`) and start it again with `npm run dev`.
4. In the app, go to **Import / Export → Data sources** and check each one shows **Connected**.

Keys stay on your computer (`.env.local` is never committed and never sent to the browser).

## Tests

```bash
npm test
```

See `CLAUDE.md` for the data schema and architecture.

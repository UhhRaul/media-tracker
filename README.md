# Media Tracker

Dark-mode personal tracker for movies, TV, books, comics, games and podcasts, with Beli-style head-to-head rankings, stats, and a timeline. Data is stored in your browser; use **Import / Export** to back it up.

## Run it on Windows (Git Bash)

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

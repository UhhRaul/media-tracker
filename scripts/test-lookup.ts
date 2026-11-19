// Parser tests against fixture responses: `npm run test:lookup`
import assert from 'node:assert/strict'
import { canSearch, mergeResults, parseComicVineIssues, parseComicVineSearch, parseRawg, parseItunes, parseMetronFirstCover, parseMetronSeries, parseMetronSeriesDetail, parseOpenLibrary, parseSteam, parseTmdbSearch, parseTmdbSeason, parseTmdbTvDetails, steamFallbackCover } from '../src/lib/lookup.ts'
import * as F from './fixtures/lookup.ts'

const movies = parseTmdbSearch(F.tmdbMovieSearch, 'movie')
assert.equal(movies[0].title, 'Dune: Part Two')
assert.equal(movies[0].meta.year, 2024)
assert.equal(movies[0].coverUrl, 'https://image.tmdb.org/t/p/w342/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg')
assert.equal(movies[1].coverUrl, '', 'missing poster → blank cover (fallback card)')

const tv = parseTmdbTvDetails(F.tmdbTvDetails)
assert.deepEqual(tv.seasons, [{ n: 1, episodes: 9 }, { n: 2, episodes: 10 }], 'specials (season 0) dropped')
assert.equal(tv.creator, 'Apple TV+')
assert.equal(tv.ended, false)
assert.equal(parseTmdbTvDetails(F.tmdbEndedDetails).ended, true)
assert.equal(parseTmdbSeason(F.tmdbSeason2).get(3), 'Who Is Alive?')

const books = parseOpenLibrary(F.openLibrarySearch)
assert.equal(books[0].meta.creator, 'Frank Herbert')
assert.equal(books[0].coverUrl, 'https://covers.openlibrary.org/b/id/11481354-L.jpg')
assert.equal(books[1].coverUrl, '')
assert.equal(books[0].meta.url, 'https://openlibrary.org/works/OL893415W')

const comics = parseMetronSeries(F.metronSeries)
assert.equal(comics[0].title, 'Saga', 'year suffix stripped from display name')
assert.equal(comics[0].total, 66)
assert.equal(comics[0].meta.year, 2012)
assert.equal(comics[1].title, 'Saga of the Swamp Thing', 'older "series" field name also works')
assert.equal(parseMetronSeriesDetail(F.metronSeriesDetail).ended, false)
assert.equal(parseMetronSeriesDetail(F.metronEndedDetail).ended, true)
assert.equal(parseMetronSeriesDetail(F.metronSeriesDetail).creator, 'Image')
assert.equal(parseMetronFirstCover(F.metronIssueList), 'https://static.metron.cloud/media/issue/saga1.jpg')

const games = parseSteam(F.steamSearch)
assert.equal(games.length, 2, 'bundles skipped')
assert.equal(games[0].title, 'Hades II')
assert.equal(games[0].coverUrl, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145350/library_600x900.jpg')
assert.equal(steamFallbackCover(games[0].coverUrl), 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145350/header.jpg')
assert.equal(steamFallbackCover('https://example.com/x.jpg'), null)
assert.equal(games[0].subtitle, 'Windows, Mac · Metascore 94')
assert.equal(parseSteam([{ type: 'app', name: 'Bare', id: 1 }] as never).length, 1, 'bare array accepted')

// Comics can search via Open Library even without a Metron login
const st = { tmdb: false, openlibrary: true, steam: true, metron: false, itunes: true, rss: true }
assert.equal(canSearch(st, 'comic'), true)
assert.equal(canSearch(st, 'movie'), false)
assert.equal(canSearch(null, 'book'), false)

const pods = parseItunes(F.itunesSearch)
assert.equal(pods[0].total, 12)
assert.equal(pods[0].rssUrl, 'https://feeds.simplecast.com/xl36XBC2')
assert.equal(pods[0].meta.creator, 'Serial Productions & The New York Times')

// Optional extra sources
assert.equal(parseComicVineSearch(F.comicVineSearch)[0].total, 66)
assert.equal(parseComicVineIssues(F.comicVineIssues).get(2), 'Chapter Two')
assert.equal(parseRawg(F.rawgSearch)[1].meta.year, 2023)

// Stacking: Steam + RAWG → interleaved, "Hades" folded into one entry, console-only Zelda added
{
  const merged = mergeResults([parseSteam(F.steamSearch), parseRawg(F.rawgSearch)])
  assert.deepEqual(merged.map((m) => m.title), ['Hades II', 'Hades', 'The Legend of Zelda: Tears of the Kingdom'])
  const hades = merged.find((m) => m.title === 'Hades')!
  assert.equal(hades.meta.source, 'steam', 'first (best) source wins')
  assert.equal(hades.meta.year, 2020, 'year borrowed from the RAWG copy')
}
// Metron + Comic Vine + Open Library: Saga appears once, keeps Metron, borrows Comic Vine's cover
{
  const merged = mergeResults([parseMetronSeries(F.metronSeries), parseComicVineSearch(F.comicVineSearch)])
  const sagas = merged.filter((m) => m.title === 'Saga')
  assert.equal(sagas.length, 1)
  assert.equal(sagas[0].meta.source, 'metron')
  assert.match(sagas[0].coverUrl, /saga1\.jpg/)
  assert.ok(merged.some((m) => m.title === 'Paper Girls'))
}
// Same title, different years → kept apart (e.g. remakes)
{
  const a = parseRawg({ results: [{ id: 1, name: 'Dune', released: '1992-01-01' }] })
  const b = parseRawg({ results: [{ id: 2, name: 'Dune', released: '2024-01-01' }] })
  assert.equal(mergeResults([a, b]).length, 2)
}
assert.equal(canSearch({ tmdb: false, openlibrary: false, steam: false, metron: false, itunes: false, rss: false, rawg: true, comicvine: false }, 'game'), true)

// Garbage in → empty, not a crash
assert.deepEqual(parseTmdbSearch({} as never, 'movie'), [])
assert.deepEqual(parseSteam({ items: 'nope' } as never), [])
console.log('lookup parser tests passed ✔')

// Parser tests against fixture responses: `npm run test:lookup`
import assert from 'node:assert/strict'
import { parseComicVineIssues, parseComicVineSearch, parseItunes, parseOpenLibrary, parseRawg, parseTmdbSearch, parseTmdbSeason, parseTmdbTvDetails } from '../src/lib/lookup.ts'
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

const comics = parseComicVineSearch(F.comicVineSearch)
assert.equal(comics[0].total, 66)
assert.equal(comics[0].meta.year, 2012)
assert.equal(comics[0].meta.creator, 'Image')
const issues = parseComicVineIssues(F.comicVineIssues)
assert.equal(issues.get(2), 'Chapter Two')
assert.equal(issues.has(3), false, 'unnamed issues are skipped')

const games = parseRawg(F.rawgSearch)
assert.equal(games[0].subtitle, '2020 · PC, Nintendo Switch')
assert.equal(games[0].meta.url, 'https://rawg.io/games/hades')

const pods = parseItunes(F.itunesSearch)
assert.equal(pods[0].total, 12)
assert.equal(pods[0].rssUrl, 'https://feeds.simplecast.com/xl36XBC2')
assert.equal(pods[0].meta.creator, 'Serial Productions & The New York Times')

// Garbage in → empty, not a crash
assert.deepEqual(parseTmdbSearch({} as never, 'movie'), [])
assert.deepEqual(parseRawg({ results: 'nope' } as never), [])
console.log('lookup parser tests passed ✔')

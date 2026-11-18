// Trimmed sample responses in each API's documented shape (used by tests and the browser mock).
export const tmdbMovieSearch = {
  page: 1,
  results: [
    { id: 693134, title: 'Dune: Part Two', release_date: '2024-02-27', poster_path: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg', overview: 'Follow the mythic journey of Paul Atreides…' },
    { id: 438631, title: 'Dune', release_date: '2021-09-15', poster_path: null, overview: '' },
  ],
}
export const tmdbTvSearch = { results: [{ id: 95396, name: 'Severance', first_air_date: '2022-02-17', poster_path: '/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg', overview: 'Mark leads a team…' }] }
export const tmdbTvDetails = {
  id: 95396,
  status: 'Returning Series',
  networks: [{ name: 'Apple TV+' }],
  created_by: [{ name: 'Dan Erickson' }],
  seasons: [
    { season_number: 0, episode_count: 3 },
    { season_number: 1, episode_count: 9 },
    { season_number: 2, episode_count: 10 },
  ],
}
export const tmdbEndedDetails = { status: 'Ended', networks: [], created_by: [{ name: 'Vince Gilligan' }], seasons: [{ season_number: 1, episode_count: 7 }] }
export const tmdbSeason2 = {
  episodes: [
    { episode_number: 1, name: 'Hello, Ms. Cobel' },
    { episode_number: 2, name: 'Goodbye, Mrs. Selvig' },
    { episode_number: 3, name: 'Who Is Alive?' },
    { episode_number: 4, name: 'Woe’s Hollow' },
    { episode_number: 5, name: 'Trojan’s Horse' },
  ],
}
export const openLibrarySearch = {
  numFound: 2,
  docs: [
    { key: '/works/OL893415W', title: 'Dune', author_name: ['Frank Herbert'], first_publish_year: 1965, cover_i: 11481354 },
    { key: '/works/OL1W', title: 'Dune Messiah', author_name: ['Frank Herbert'], first_publish_year: 1969 },
  ],
}
export const comicVineSearch = {
  status_code: 1,
  results: [
    {
      id: 49901,
      name: 'Saga',
      start_year: '2012',
      count_of_issues: 66,
      publisher: { name: 'Image' },
      image: { medium_url: 'https://comicvine.gamespot.com/a/uploads/scale_medium/saga1.jpg' },
      site_detail_url: 'https://comicvine.gamespot.com/saga/4050-49901/',
      deck: 'From Brian K. Vaughan and Fiona Staples.',
    },
  ],
}
export const comicVineIssues = {
  results: [
    { issue_number: '1', name: 'Chapter One' },
    { issue_number: '2', name: 'Chapter Two' },
    { issue_number: '3', name: null },
  ],
}
export const rawgSearch = {
  results: [
    { id: 3328, slug: 'hades', name: 'Hades', released: '2020-09-17', background_image: 'https://media.rawg.io/media/games/hades.jpg', platforms: [{ platform: { name: 'PC' } }, { platform: { name: 'Nintendo Switch' } }] },
  ],
}
export const itunesSearch = {
  resultCount: 1,
  results: [
    {
      collectionId: 917918570,
      collectionName: 'Serial',
      artistName: 'Serial Productions & The New York Times',
      artworkUrl600: 'https://is1-ssl.mzstatic.com/image/serial600.jpg',
      feedUrl: 'https://feeds.simplecast.com/xl36XBC2',
      trackCount: 12,
      releaseDate: '2014-10-03T00:00:00Z',
      collectionViewUrl: 'https://podcasts.apple.com/us/podcast/serial/id917918570',
    },
  ],
}
export const rssFeed = `<?xml version="1.0"?>
<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" version="2.0"><channel>
<item><title>Ep 3: Leakin Park</title><pubDate>Thu, 16 Oct 2014 10:00:00 GMT</pubDate></item>
<item><title>Ep 2: The Breakup</title><pubDate>Thu, 09 Oct 2014 10:00:00 GMT</pubDate></item>
<item><title>Ep 1: The Alibi</title><pubDate>Thu, 02 Oct 2014 10:00:00 GMT</pubDate></item>
</channel></rss>`

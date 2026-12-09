// Sanity tests for the ranking engine: `npm run test:ranking`
import assert from 'node:assert/strict'
import { answer, finish, inBand, isDone, itemPool, onLeaderboard, pivotIndex, poolEligible, skipPlacement, startSearch, tierForScore } from '../src/lib/ranking.ts'
import type { MediaItem, Tier } from '../src/types.ts'

let seq = 0
const make = (title: string, rating: number | null = null): MediaItem => ({
  id: `id${seq++}`, title, coverUrl: '', category: 'book', status: 'completed', startDate: null,
  completionDate: null, notes: '', rating, provisional: false, tier: null,
  progress: { current: null, total: null, season: null, unit: 'Chapter' }, seriesEnded: false, rssUrl: '', meta: null,
  createdAt: new Date().toISOString(), updatedAt: new Date(Date.now() + seq).toISOString(), deletedAt: null,
})

function insert(items: MediaItem[], target: MediaItem, tier: Tier, truth: Map<string, number>) {
  let s = startSearch(items, target.id, tier)
  let guard = 0
  while (!isDone(s)) {
    const pivot = s.list[pivotIndex(s)]
    s = answer(s, truth.get(target.id)! > truth.get(pivot.id)!)
    assert.ok(guard++ < 50, 'search did not terminate')
  }
  const p = finish(s, tier)
  for (const it of items) if (p.rebalanced.has(it.id)) it.rating = p.rebalanced.get(it.id)!
  target.rating = p.score
  items.push(target)
  return s.comparisons
}

// 1) 60 random items in one band always end up in true order, all scores inside the band.
for (const tier of ['great', 'good', 'fine', 'bad'] as Tier[]) {
  for (let trial = 0; trial < 20; trial++) {
    const items: MediaItem[] = []
    const truth = new Map<string, number>()
    let maxComparisons = 0
    for (let i = 0; i < 60; i++) {
      const it = make(`b${i}`)
      truth.set(it.id, Math.random())
      maxComparisons = Math.max(maxComparisons, insert(items, it, tier, truth))
    }
    const sorted = [...items].sort((a, b) => b.rating! - a.rating!)
    for (let i = 1; i < sorted.length; i++) {
      assert.ok(sorted[i - 1].rating! > sorted[i].rating!, `duplicate/unsorted scores in ${tier}`)
      assert.ok(truth.get(sorted[i - 1].id)! > truth.get(sorted[i].id)!, `wrong order in ${tier}`)
    }
    for (const it of items) assert.ok(inBand(it.rating!, tier), `${it.rating} escaped ${tier} band`)
    assert.ok(maxComparisons <= 7, `too many comparisons: ${maxComparisons}`)
  }
}

// 2) First item in a band gets the seed score.
{
  const t = make('first')
  const s = startSearch([], t.id, 'great')
  assert.equal(finish(s, 'great').score, 4.5)
}

// 3) Provisional items are compared first; skip lands in the median vicinity.
{
  const a = make('a', 3.8), b = make('b', 3.5), c = make('c', 3.2)
  b.provisional = true
  const t = make('t')
  const s = startSearch([a, b, c], t.id, 'good')
  assert.equal(s.list[pivotIndex(s)].id, b.id)
  const sk = skipPlacement(s, 'good')
  assert.ok(sk.score < 3.8 && sk.score > 3.2)
}

// 4) Series only join the category pool once completed AND ended.
{
  const ongoing = make('ongoing', 4); ongoing.category = 'tv'
  const ended = make('ended', 4.2); ended.category = 'tv'; ended.seriesEnded = true
  const book = make('book', 3)
  assert.equal(poolEligible(ongoing), false)
  assert.equal(poolEligible(ended), true)
  assert.equal(poolEligible(book), true)
  const t = make('t'); t.category = 'tv'
  assert.deepEqual(itemPool([ongoing, ended, book], t).map((i) => i.id), [ended.id])
}

// 5) Podcasts never join the comparison pool, but sit on the leaderboard once they have a rating.
{
  const pod = make('pod', null); pod.category = 'podcast'; pod.status = 'in_progress'
  assert.equal(poolEligible(pod), false)
  assert.equal(onLeaderboard(pod), false)
  pod.rating = 4.1
  assert.equal(onLeaderboard(pod), true)
  pod.status = 'completed'
  assert.equal(poolEligible(pod), false)
}

assert.equal(tierForScore(4), 'great')
assert.equal(tierForScore(3.99), 'good')
assert.equal(tierForScore(0), 'bad')
console.log('ranking tests passed ✔')

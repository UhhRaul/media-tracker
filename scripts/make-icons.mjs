// Builds the app icons in public/ from public/favicon.svg (the WormholeLogo drawing).
// Run after changing the logo:  npm run icons
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const svg = readFileSync('public/favicon.svg', 'utf8')
// The drawing without its rounded charcoal tile, so it can be placed on a full-bleed square.
const art = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect[^>]*\/>/, '')
const CHARCOAL = '#202729'

/** Full square background with the drawing scaled to `scale` and centered (for maskable / Apple icons). */
const square = (scale) => {
  const off = (64 - 64 * scale) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${CHARCOAL}"/><g transform="translate(${off} ${off}) scale(${scale})">${art}</g></svg>`
}

const out = [
  ['public/icon-192.png', svg, 192], // "any": the rounded tile as-is
  ['public/icon-512.png', svg, 512],
  ['public/icon-maskable-512.png', square(0.72), 512], // Android crops to a circle/squircle: keep the art in the middle
  ['public/apple-touch-icon.png', square(0.86), 180], // iOS rounds the corners itself
]
for (const [file, src, size] of out) {
  await sharp(Buffer.from(src), { density: 72 * (size / 64) }).resize(size, size).png().toFile(file)
  console.log('wrote', file)
}

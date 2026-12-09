import { useEffect, useState } from 'react'

/** Theme choice: 'system' follows the device. Stored per browser (not synced). index.html applies it before first paint. */
export type ThemePref = 'system' | 'dark' | 'light'
export const THEME_KEY = 'wormhole:theme'
const ORDER: ThemePref[] = ['system', 'dark', 'light']

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'dark' || v === 'light' ? v : 'system'
  } catch {
    return 'system'
  }
}

const lightQuery = () => window.matchMedia('(prefers-color-scheme: light)')

function apply(pref: ThemePref) {
  const theme = pref === 'system' ? (lightQuery().matches ? 'light' : 'dark') : pref
  document.documentElement.dataset.theme = theme
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(readPref)

  useEffect(() => {
    apply(pref)
    try {
      if (pref === 'system') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, pref)
    } catch {
      /* storage blocked: still works for this visit */
    }
    if (pref !== 'system') return
    const q = lightQuery()
    const onChange = () => apply('system')
    q.addEventListener('change', onChange)
    return () => q.removeEventListener('change', onChange)
  }, [pref])

  const cycle = () => setPref((p) => ORDER[(ORDER.indexOf(p) + 1) % ORDER.length])
  return { pref, setPref, cycle }
}

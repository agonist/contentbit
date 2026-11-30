'use client'

import { useEffect, useState } from 'react'

/** A choice that every instance on the site shares, and that the browser remembers. */
export function useSharedChoice<T extends string>(
  key: string,
  choices: readonly T[],
  initial: T,
): [T, (next: T) => void] {
  const [choice, setChoice] = useState<T>(initial)

  useEffect(() => {
    const saved = localStorage.getItem(key) as T | null
    if (saved && choices.includes(saved)) setChoice(saved)
    const onSync = (e: Event) => setChoice((e as CustomEvent<T>).detail)
    window.addEventListener(key, onSync)
    return () => window.removeEventListener(key, onSync)
  }, [key, choices])

  function select(next: T) {
    setChoice(next)
    localStorage.setItem(key, next)
    window.dispatchEvent(new CustomEvent(key, { detail: next }))
  }

  return [choice, select]
}

'use client'

import { useCallback, useSyncExternalStore } from 'react'

/** A choice that every instance on the site shares, and that the browser remembers. */
export function useSharedChoice<T extends string>(
  key: string,
  choices: readonly T[],
  initial: T,
): [T, (next: T) => void] {
  const subscribe = useCallback(
    (onChange: () => void) => {
      window.addEventListener(key, onChange)
      return () => window.removeEventListener(key, onChange)
    },
    [key],
  )
  const saved = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key),
    () => null,
  )
  const choice = choices.find((option) => option === saved) ?? initial

  function select(next: T) {
    localStorage.setItem(key, next)
    window.dispatchEvent(new Event(key))
  }

  return [choice, select]
}

import React from 'react'

export function DarkToggle({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button
      onClick={toggle}
      className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center transition-all duration-200 text-lg"
      title="Toggle theme"
    >
      {dark ? '☀️' : '🌙'}
    </button>
  )
}

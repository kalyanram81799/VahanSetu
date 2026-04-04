import React from 'react'
import { Toast } from '../hooks/useToast'

interface Props {
  toasts: Toast[]
  remove: (id: number) => void
}

export function ToastContainer({ toasts, remove }: Props) {
  return (
    <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`toast flex items-center gap-3 px-5 py-4 rounded-2xl shadow-2xl text-sm font-medium max-w-sm cursor-pointer
            ${t.type === 'success' ? 'bg-emerald-500 text-white' :
              t.type === 'error' ? 'bg-red-500 text-white' :
              'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'}`}
          onClick={() => remove(t.id)}
        >
          <span>
            {t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : 'ℹ'}
          </span>
          {t.message}
        </div>
      ))}
    </div>
  )
}

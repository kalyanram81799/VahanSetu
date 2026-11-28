import React, { useState } from 'react'
import { supabase, UserRole } from '../lib/supabase'
import { Spinner } from '../components/Spinner'

interface Props {
  userId: string
  onComplete: () => void
}

export function RoleSelect({ userId, onComplete }: Props) {
  const [role, setRole] = useState<UserRole | null>(null)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!role) return
    setLoading(true)
    setError('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user || authData.user.id !== userId) {
        throw new Error('The authenticated account could not be verified.')
      }

      const digits = phone.replace(/\D/g, '')
      const normalizedPhone =
        digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits
      if (!/^\d{10}$/.test(normalizedPhone)) {
        throw new Error('Enter a valid 10-digit phone number.')
      }

      const { error } = await supabase.rpc('create_own_user_profile', {
        p_role: role,
        p_full_name: fullName.trim(),
        p_phone: normalizedPhone,
      })
      if (error) {
        setError(error.message)
        console.error('Profile save error:', error)
      } else {
        onComplete()
      }
    } catch (err) {
      setError('Failed to save profile. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-6">
      <div className="w-full max-w-lg animate-slide-up">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl font-bold mb-2">Set up your account</h1>
          <p className="text-[rgb(var(--muted))]">Tell us who you are to personalize your dashboard</p>
        </div>

        <div className="glass-card">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Role selection */}
            <div>
              <label className="block text-sm font-semibold mb-3">I am a...</label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: 'driver' as UserRole, icon: '🚛', title: 'Driver', desc: 'Find loads for your return trips' },
                  { id: 'shipper' as UserRole, icon: '📦', title: 'Shipper', desc: 'Post loads and track deliveries' },
                ].map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    className={`p-5 rounded-2xl border-2 text-left transition-all duration-200 ${
                      role === r.id
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20'
                        : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="text-3xl mb-2">{r.icon}</div>
                    <div className="font-semibold">{r.title}</div>
                    <div className="text-xs text-[rgb(var(--muted))] mt-1">{r.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Profile fields */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Rajesh Kumar"
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="input-field"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full flex items-center justify-center gap-2"
              disabled={!role || !fullName.trim() || loading}
            >
              {loading ? <Spinner size="sm" /> : null}
              {loading ? 'Saving...' : 'Continue to Dashboard →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

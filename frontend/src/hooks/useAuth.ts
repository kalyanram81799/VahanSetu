
import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase, UserProfile } from '../lib/supabase'
import type { Session } from '@supabase/supabase-js'

export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profileComplete, setProfileComplete] = useState(false)
  const [loading, setLoading] = useState(true)
  const profileLoadSequence = useRef(0)
  const sessionGeneration = useRef(0)
  const currentAuthUserId = useRef<string | null>(null)

  const loadUser = useCallback(async (authUserId: string, generation: number) => {
    const requestSequence = ++profileLoadSequence.current
    const requestIsCurrent = () =>
      requestSequence === profileLoadSequence.current &&
      generation === sessionGeneration.current &&
      currentAuthUserId.current === authUserId

    try {
      const { data, error } = await supabase
        .from('users')
        .select(`
          id,
          role,
          full_name,
          phone,
          created_at,
          approval_status,
          license_status,
          license_submitted,
          license_submitted_at,
          admin_message,
          truck_type,
          truck_capacity,
          truck_number,
          license_number,
          experience_years,
          preferred_routes,
          preferred_locations,
          company_name,
          gst_number,
          cargo_types,
          business_address
        `)
        .eq('auth_user_id', authUserId)
        .maybeSingle()

      if (error) throw error

      if (!requestIsCurrent()) return

      if (!data) {
        setUser(null)
        setProfileComplete(false)
        return
      }

      const userData = data as UserProfile
      setUser(userData)

      const complete = userData.role === 'driver'
        ? !!(
            userData.truck_type &&
            userData.license_number &&
            userData.experience_years
          )
        : userData.role === 'shipper'
          ? !!(userData.company_name && userData.cargo_types)
          : true

      setProfileComplete(complete)
    } catch (error) {
      if (!requestIsCurrent()) return
      console.error('Error loading user profile:', error)
      setUser(null)
      setProfileComplete(false)
    } finally {
      if (requestIsCurrent()) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return

      const previousAuthUserId = currentAuthUserId.current
      const generation = ++sessionGeneration.current
      profileLoadSequence.current += 1
      currentAuthUserId.current = nextSession?.user.id ?? null
      setSession(nextSession)

      if (nextSession) {
        if (previousAuthUserId !== nextSession.user.id) {
          setUser(null)
          setProfileComplete(false)
          setLoading(true)
        }

        Promise.resolve().then(() => {
          if (
            active &&
            generation === sessionGeneration.current &&
            currentAuthUserId.current === nextSession.user.id
          ) {
            void loadUser(nextSession.user.id, generation)
          }
        })
      } else {
        setUser(null)
        setProfileComplete(false)
        setLoading(false)
      }
    })

    const initializeAuth = async () => {
      const startingGeneration = sessionGeneration.current
      const { data, error } = await supabase.auth.getSession()

      if (!active || sessionGeneration.current !== startingGeneration) return

      if (error) {
        console.error('Error restoring session:', error)
        sessionGeneration.current += 1
        profileLoadSequence.current += 1
        currentAuthUserId.current = null
        setSession(null)
        setUser(null)
        setProfileComplete(false)
        setLoading(false)
        return
      }

      const generation = ++sessionGeneration.current
      currentAuthUserId.current = data.session?.user.id ?? null
      setSession(data.session)

      if (data.session) {
        await loadUser(data.session.user.id, generation)
      } else {
        profileLoadSequence.current += 1
        setUser(null)
        setProfileComplete(false)
        setLoading(false)
      }
    }

    void initializeAuth()

    return () => {
      active = false
      sessionGeneration.current += 1
      profileLoadSequence.current += 1
      currentAuthUserId.current = null
      subscription.unsubscribe()
    }
  }, [loadUser])

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Logout failed:', error)
      throw error
    }

    setSession(null)
    sessionGeneration.current += 1
    profileLoadSequence.current += 1
    currentAuthUserId.current = null
    setUser(null)
    setProfileComplete(false)
    setLoading(false)
  }, [])

  const refetchProfile = useCallback(async () => {
    const startingGeneration = sessionGeneration.current
    const { data, error } = await supabase.auth.getSession()

    if (error) {
      console.error('Unable to retrieve session:', error)
      return
    }

    if (startingGeneration !== sessionGeneration.current) return

    const previousAuthUserId = currentAuthUserId.current
    const generation = ++sessionGeneration.current
    currentAuthUserId.current = data.session?.user.id ?? null
    profileLoadSequence.current += 1
    if (data.session) {
      if (previousAuthUserId !== data.session.user.id) {
        setUser(null)
        setProfileComplete(false)
        setLoading(true)
      }
      setSession(data.session)
      await loadUser(data.session.user.id, generation)
    } else {
      profileLoadSequence.current += 1
      setSession(null)
      setUser(null)
      setProfileComplete(false)
    }
  }, [loadUser])

  const refreshAuth = refetchProfile

  return {
    session,
    user,
    profile: user,
    profileComplete,
    loading,
    logout,
    refetchProfile,
    refreshAuth
  }
}

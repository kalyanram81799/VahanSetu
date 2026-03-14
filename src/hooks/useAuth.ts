import { useState, useEffect, useCallback } from 'react'
import { supabase, UserProfile } from '../lib/supabase'

export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [profileComplete, setProfileComplete] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const loadUser = useCallback(() => {
    // Check for stored user data
    const storedUser = localStorage.getItem('user')
    if (storedUser) {
      try {
        const userData = JSON.parse(storedUser)
        setUser(userData)
        // Check if profile is complete
        const complete = userData.role === 'driver'
          ? !!(userData.truck_type && userData.license_number && userData.experience_years)
          : userData.role === 'shipper'
            ? !!(userData.company_name && userData.cargo_types)
            : true // admin accounts do not require extra setup
        setProfileComplete(complete)
      } catch (error) {
        console.error('Error parsing stored user data:', error)
        localStorage.removeItem('user')
        setUser(null)
        setProfileComplete(false)
      }
    } else {
      setUser(null)
      setProfileComplete(false)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadUser()
  }, [loadUser, refreshTrigger])

  // Listen for storage changes (works across tabs)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'user') {
        loadUser()
      }
    }

    const handleAuthChange = () => {
      loadUser()
    }

    window.addEventListener('storage', handleStorageChange)
    window.addEventListener('auth-change', handleAuthChange)
    return () => {
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('auth-change', handleAuthChange)
    }
  }, [loadUser])

  async function logout() {
    setUser(null)
    setProfileComplete(false)
    localStorage.removeItem('user')
  }

  function refetchProfile() {
    loadUser()
  }

  // Function to trigger refresh from login/signup
  function refreshAuth() {
    setRefreshTrigger(prev => prev + 1)
  }

  return {
    session: null, // Not used anymore
    user,
    profile: user,
    profileComplete,
    loading,
    logout,
    refetchProfile,
    refreshAuth
  }
}

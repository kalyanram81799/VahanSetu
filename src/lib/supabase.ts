import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Check your .env file.')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type UserRole = 'driver' | 'shipper' | 'admin'

export interface UserProfile {
  id: string
  role: UserRole
  full_name: string
  phone: string
  password?: string // Added for direct database storage
  created_at: string
  // Driver specific
  truck_type?: string
  truck_capacity?: string
  experience_years?: string
  license_number?: string
  truck_number?: string
  preferred_routes?: string
  // Shipper specific
  company_name?: string
  gst_number?: string
  cargo_types?: string
  business_address?: string
}

export interface Load {
  id: string
  shipper_id: string
  driver_id: string | null
  pickup_lat: number
  pickup_lng: number
  pickup_city?: string
  drop_lat: number
  drop_lng: number
  drop_city?: string
  status: 'available' | 'assigned' | 'in_transit' | 'delivered'
  price: number
  created_at: string
}

export interface Rating {
  id: string
  load_id: string
  driver_id: string
  shipper_id: string
  rating: number
  comment?: string
  created_at: string
}

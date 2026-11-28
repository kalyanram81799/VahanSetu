import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Check your .env file.')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type UserRole = 'driver' | 'shipper' | 'admin'

export type ApprovalStatus = 'active' | 'pending_review' | 'disabled' | 'rejected'
export type LicenseStatus = 'pending' | 'approved' | 'rejected'

export interface UserProfile {
  id: string
  role: UserRole
  full_name: string
  phone: string

  created_at: string
  // Approval / status
  approval_status?: ApprovalStatus
  license_status?: LicenseStatus
  license_submitted?: boolean
  license_submitted_at?: string
  preferred_language?: 'en' | 'hi' | 'te'
  admin_message?: string
  // Location tracking
  current_lat?: number
  current_lng?: number
  last_location_update?: string
  // Driver specific
  truck_type?: string
  truck_capacity?: string
  experience_years?: string
  license_number?: string
  truck_number?: string
  preferred_routes?: string
  preferred_locations?: string // JSON array of location strings
  // Shipper specific
  company_name?: string
  gst_number?: string
  cargo_types?: string
  business_address?: string
}

export interface AuditLog {
  id: string
  admin_id: string
  admin_name: string
  action: string
  target_user_id: string
  target_user_name: string
  details: string
  created_at: string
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
  cargo_type?: string
  cargo_weight?: number | string
  required_vehicle_type?: string
  customer_name?: string
  customer_phone?: string
  trafficHotspotCount?: number
  accidentZoneCount?: number
  created_at: string
}

export const LOAD_SAFE_COLUMNS =
  'id, shipper_id, driver_id, pickup_lat, pickup_lng, pickup_city, drop_lat, drop_lng, drop_city, status, price, cargo_type, cargo_weight, required_vehicle_type, created_at'

export interface Rating {
  id: string
  load_id: string
  driver_id: string
  shipper_id: string
  rating: number
  comment?: string
  created_at: string
}

export interface ProfileRatingSummary {
  profile_id: string
  average_rating: number
  rating_count: number
}

export type RecruitmentStatus = 'pending' | 'accepted' | 'rejected'

export interface DriverRecruitment {
  id: string
  shipper_id: string
  driver_id: string
  load_id: string
  status: RecruitmentStatus
  created_at: string
}

export interface DriverCandidate {
  id: string
  full_name: string
  phone: string
  truck_type?: string
  truck_capacity?: string
  preferred_locations?: string
  license_number?: string
  current_lat?: number
  current_lng?: number
  approval_status?: ApprovalStatus
  availability_status: 'online' | 'offline'
  rating: number
}

import { createClient } from '@supabase/supabase-js'
import { fetchSupabaseConfig } from './api'

let cachedClient = null
let cachedKeySignature = ''

export async function getSupabaseRuntime() {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '')
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

  let url = envUrl
  let anonKey = envKey
  let configured = Boolean(url && anonKey)

  if (!configured) {
    try {
      const cfg = await fetchSupabaseConfig()
      if (cfg?.configured && cfg.url && cfg.anon_key) {
        url = cfg.url.trim().replace(/\/+$/, '')
        anonKey = cfg.anon_key.trim()
        configured = true
      }
    } catch {
      configured = false
    }
  }

  if (!configured) {
    return { configured: false, client: null }
  }

  const sig = `${url}|${anonKey}`
  if (!cachedClient || cachedKeySignature !== sig) {
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
    cachedKeySignature = sig
  }

  return { configured: true, client: cachedClient }
}

export async function signOutSupabase() {
  if (cachedClient) {
    try {
      await cachedClient.auth.signOut()
    } catch {
      // ignore Supabase client sign-out error
    }
  }
}

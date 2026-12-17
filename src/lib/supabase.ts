import { createClient } from '@supabase/supabase-js';
import { demoFetch } from './demoBackend';

/**
 * Database connection. The values come from the build configuration, never from the code:
 * - locally: a `.env` file (see `.env.example`)
 * - on GitHub Pages: the repository secrets VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
 * Without them the site runs in TEST MODE: the admin panel opens without a password and every
 * change is kept only in this browser (see demoBackend.ts), so all features can be tried safely.
 */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = /^https:\/\/.+/.test(url) && key.length > 20;
/** True while no real database is connected: data lives only in this browser. */
export const isDemoMode = !isSupabaseConfigured;

export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://modo-prueba.romstil.local',
  isSupabaseConfigured ? key : 'modo-prueba-sin-base-de-datos',
  isSupabaseConfigured ? undefined : { global: { fetch: demoFetch }, auth: { autoRefreshToken: false } },
);

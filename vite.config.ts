import { defineConfig, loadEnv } from 'vite';
import { publicSupabaseConfig } from './src/publicSupabaseConfig';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_'),
    key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (key) {
    let role = '';
    try {
      role = JSON.parse(
        Buffer.from(key.split('.')[1] ?? '', 'base64url').toString(),
      ).role;
    } catch {}
    if (key.startsWith('sb_secret_') || role === 'service_role')
      throw Error(
        'VITE_SUPABASE_PUBLISHABLE_KEY must be a public publishable/anon key, never a server secret.',
      );
  }
  if (process.env.VERCEL_ENV === 'preview') {
    const config = publicSupabaseConfig({ ...process.env, ...env });
    if (
      !config &&
      process.env.VERCEL_GIT_COMMIT_REF === 'preview/life-map-collapse'
    )
      throw Error(
        'Missing valid public Supabase configuration for Vercel Preview. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for this branch.',
      );
    if (config) {
      process.env.VITE_SUPABASE_URL = config.url;
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY = config.key;
    }
  }
  return { plugins: [react()] };
});

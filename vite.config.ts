import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_'),
    key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  // The shared V2 preview must support account sync. Local builds can run as guests.
  if (
    process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'feature/lbd-focus-v2' &&
    (!env.VITE_SUPABASE_URL?.trim() || !key?.trim())
  ) {
    throw Error(
      'V2 preview requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    );
  }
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
  return { plugins: [react()], define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA || 'local-build') } };
});

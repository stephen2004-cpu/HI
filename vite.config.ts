import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(() => {
  return {
    plugins: [
      react(),
      {
        name: 'verify-supabase-auth',
        async configResolved({ env, command }) {
          const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
          const url = env.VITE_SUPABASE_URL;
          if (key) {
            let role = '';
            try {
              role = JSON.parse(
                Buffer.from(key.split('.')[1] ?? '', 'base64url').toString(),
              ).role;
            } catch {}
            if (key.trim().startsWith('sb_secret_') || role === 'service_role')
              throw Error(
                'VITE_SUPABASE_PUBLISHABLE_KEY must be a public publishable/anon key, never a server secret.',
              );
          }
          if (command !== 'build' || process.env.VERCEL_ENV !== 'preview')
            return;
          if (!url?.trim() || !key?.trim()) {
            throw Error(
              'Every Vercel Preview requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Check branch overrides.',
            );
          }
          const endpoint = new URL(url);
          if (
            endpoint.protocol !== 'https:' ||
            endpoint.username ||
            endpoint.password ||
            endpoint.search ||
            endpoint.hash ||
            endpoint.pathname !== '/' ||
            key !== key.trim()
          )
            throw Error('Invalid Supabase Preview configuration');
          const response = await fetch(new URL('/auth/v1/settings', endpoint), {
            headers: { apikey: key },
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
          });
          if (!response.ok || (await response.json()).external?.email !== true)
            throw Error(
              'Supabase email login unavailable. Verify Preview project URL, public key and email provider.',
            );
          console.info('Verified Supabase Auth email provider for Preview');
        },
      },
    ],
    define: {
      'import.meta.env.VITE_BUILD_ID': JSON.stringify(
        process.env.VERCEL_GIT_COMMIT_SHA || 'local-build',
      ),
    },
  };
});

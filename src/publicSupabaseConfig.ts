type Env = Record<string, string | undefined>;

export function publicSupabaseConfig(env: Env) {
  // Keep URL and key together so credentials never cross projects.
  for (const prefix of ['VITE_', 'NEXT_PUBLIC_', '']) {
    const url = env[prefix + 'SUPABASE_URL']?.trim();
    const key =
      env[prefix + 'SUPABASE_PUBLISHABLE_KEY']?.trim() ||
      env[prefix + 'SUPABASE_ANON_KEY']?.trim();
    if (!url || !key) continue;
    let anon = false;
    const parts = key.split('.');
    if (parts.length === 3) {
      try {
        anon =
          JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
            .role === 'anon';
      } catch {}
    }
    if (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key) && !anon) continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password)
        return { url: parsed.origin, key };
    } catch {}
  }
}

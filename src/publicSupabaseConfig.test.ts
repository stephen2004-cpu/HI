import { expect, test } from 'vitest';
import { publicSupabaseConfig as resolve } from './publicSupabaseConfig';

const url = 'https://test.supabase.co';
const key = 'sb_publishable_test';
test.each(['VITE_', 'NEXT_PUBLIC_', ''])(
  'reads %s public configuration',
  (prefix) => {
    expect(
      resolve({
        [prefix + 'SUPABASE_URL']: url,
        [prefix + 'SUPABASE_PUBLISHABLE_KEY']: key,
      }),
    ).toEqual({ url, key });
  },
);
test('rejects mixed projects and privileged keys', () => {
  expect(
    resolve({ VITE_SUPABASE_URL: url, SUPABASE_ANON_KEY: key }),
  ).toBeUndefined();
  for (const role of ['anon', 'service_role']) {
    const jwt = 'a.' + btoa(JSON.stringify({ role })) + '.b';
    expect(resolve({ SUPABASE_URL: url, SUPABASE_ANON_KEY: jwt })?.key).toBe(
      role === 'anon' ? jwt : undefined,
    );
  }
  expect(
    resolve({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_test' }),
  ).toBeUndefined();
});

import { afterEach, expect, it, vi } from 'vitest';
import handler from '../api/speak-feedback.js';

const transcript = 'Đây là ví dụ về thói quen đọc sách.';
const criteria = Object.fromEntries(
  ['clear', 'correct', 'concise'].map((key) => [
    key,
    {
      status: 'met',
      comment: 'Nêu rõ chủ đề.',
      evidence: 'thói quen đọc sách',
    },
  ]),
);
function config() {
  vi.stubEnv('OPENAI_API_KEY', 'example-test-key');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://auth.example.invalid');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
}
function call(method, body, authorization) {
  const res = {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
  return handler({ method, headers: { authorization }, body }, res).then(
    () => res,
  );
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('returns unavailable without an API key and does not synthesize feedback', async () => {
  vi.stubEnv('OPENAI_API_KEY', '');
  const sent = vi.fn();
  vi.stubGlobal('fetch', sent);
  expect((await call('GET')).json).toHaveBeenCalledWith({ available: false });
  expect((await call('POST')).status).toHaveBeenCalledWith(503);
  expect(sent).not.toHaveBeenCalled();
});

it('authenticates and passes real transcript input to the configured provider transport', async () => {
  config();
  const sent = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'test-user' }))
    .mockResolvedValueOnce(
      Response.json({
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({ criteria, priorities: [] }),
              },
            ],
          },
        ],
      }),
    );
  vi.stubGlobal('fetch', sent);
  expect((await call('POST', {}, undefined)).status).toHaveBeenCalledWith(401);
  const res = await call(
    'POST',
    { topic: 'Đọc sách', transcript },
    'Bearer test-user-token',
  );
  expect(res.status).toHaveBeenCalledWith(200);
  expect(sent).toHaveBeenCalledTimes(2);
  expect(String(sent.mock.calls[0][0])).toBe(
    'https://auth.example.invalid/auth/v1/user',
  );
  expect(sent.mock.calls[1][0]).toBe('https://api.openai.com/v1/responses');
  expect(JSON.parse(sent.mock.calls[1][1].body)).toMatchObject({
    store: false,
    input: JSON.stringify({ topic: 'Đọc sách', transcript }),
  });
  expect(res.json).toHaveBeenCalledWith({
    transcript,
    feedback: { criteria, priorities: [] },
  });
});

it('rejects provider evidence absent from the submitted transcript', async () => {
  config();
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: 'test-user' }))
      .mockResolvedValueOnce(
        Response.json({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify({
                    criteria: {
                      ...criteria,
                      correct: {
                        ...criteria.correct,
                        evidence: 'một trích dẫn bịa',
                      },
                    },
                    priorities: [],
                  }),
                },
              ],
            },
          ],
        }),
      ),
  );
  expect(
    (
      await call(
        'POST',
        { topic: 'Đọc sách', transcript },
        'Bearer test-user-token',
      )
    ).status,
  ).toHaveBeenCalledWith(502);
});

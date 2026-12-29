import { describe, expect, it, vi, afterEach } from 'vitest';
import { runGenerativeVton } from '../src/engine/vtonAdapter';

describe('runGenerativeVton adapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects empty API key without calling fetch', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const res = await runGenerativeVton('data:image/jpeg;base64,a', 'data:image/png;base64,b', {
      provider: 'fal-fashn',
      apiKey: '   ',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errorClass).toBe('critical');
      expect(res.retryable).toBe(false);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('retries transient 429 and resolves on subsequent 200', async () => {
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ images: [{ url: 'https://cdn.example/out.png' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const res = await runGenerativeVton('data:image/jpeg;base64,a', 'data:image/png;base64,b', {
      provider: 'fal-fashn',
      apiKey: 'fal_test_key',
    });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(res).toEqual({
      ok: true,
      imageUrl: 'https://cdn.example/out.png',
      provider: 'fal-fashn',
    });
  });

  it('classifies 401 as critical without retrying', async () => {
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }));

    const res = await runGenerativeVton('data:image/jpeg;base64,a', 'data:image/png;base64,b', {
      provider: 'fal-idm-vton',
      apiKey: 'bad_key',
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errorClass).toBe('critical');
    }
  });
});

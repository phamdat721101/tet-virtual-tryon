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

  it('runs free HuggingFace IDM-VTON Gradio upload + call + SSE completion without API key', async () => {
    const sseBody = [
      'event: generating',
      'data: null',
      '',
      'event: complete',
      'data: [{"url":"https://yisol-idm-vton.hf.space/gradio_api/file=/tmp/out.png"}]',
      '',
    ].join('\n');

    const spy = vi
      .spyOn(globalThis, 'fetch')
      // data/asset fetches for person + garment blobs
      .mockResolvedValueOnce(new Response(new Blob(['p'], { type: 'image/jpeg' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(new Blob(['g'], { type: 'image/png' }), { status: 200 }))
      // Gradio uploads for person + garment
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/person.jpg']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/garment.png']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      // /gradio_api/call/tryon
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event_id: 'evt_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      // SSE stream
      .mockResolvedValueOnce(new Response(sseBody, { status: 200 }));

    const res = await runGenerativeVton(
      'data:image/jpeg;base64,a',
      '/garments/ao-dai-hoa-mai.png',
      { provider: 'hf-idm-vton', apiKey: '' },
      'Vietnamese crimson Ao Dai dress',
    );
    expect(spy).toHaveBeenCalledTimes(6);
    expect(res).toEqual({
      ok: true,
      imageUrl: 'https://yisol-idm-vton.hf.space/gradio_api/file=/tmp/out.png',
      provider: 'hf-idm-vton',
    });
  });

  it('falls back to mirror HF space and returns readable error when free GPU quota is saturated', async () => {
    const errSse = 'event: error\ndata: "You have exceeded your GPU quota"\n\n';
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(new Blob(['p'], { type: 'image/jpeg' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(new Blob(['g'], { type: 'image/png' }), { status: 200 }))
      // Primary space
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/person.jpg']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/garment.png']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event_id: 'evt_quota_1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(errSse, { status: 200 }))
      // Mirror space (nymbo-virtual-try-on)
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/person2.jpg']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(['/tmp/garment2.png']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event_id: 'evt_quota_2' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(errSse, { status: 200 }));

    const res = await runGenerativeVton(
      'data:image/jpeg;base64,a',
      '/garments/ao-dai-hoa-mai.png',
      { provider: 'hf-idm-vton', apiKey: '' },
    );
    expect(spy).toHaveBeenCalledTimes(10);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain('GPU quota');
    }
  });
});

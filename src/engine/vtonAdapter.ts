import type { VtonProviderConfig } from '../types/tryon';

export type ErrorClass = 'transient' | 'permanent' | 'critical';

export interface ClassifiedVtonResult {
  ok: true;
  imageUrl: string;
  provider: VtonProviderConfig['provider'];
}

export interface ClassifiedVtonError {
  ok: false;
  errorClass: ErrorClass;
  message: string;
  retryable: boolean;
}

export type VtonResponse = ClassifiedVtonResult | ClassifiedVtonError;

const HF_IDM_VTON_SPACES = [
  'https://yisol-idm-vton.hf.space',
  'https://nymbo-virtual-try-on.hf.space',
];

function classifyHttpStatus(status: number): ErrorClass {
  if (status === 401 || status === 403) return 'critical';
  if (status === 429 || status >= 500) return 'transient';
  return 'permanent';
}

async function urlToBlob(srcUrl: string): Promise<Blob> {
  const res = await fetch(srcUrl);
  if (!res.ok) throw new Error(`Không đọc được ảnh nguồn (${res.status}).`);
  return await res.blob();
}

async function uploadToGradio(
  spaceBase: string,
  blob: Blob,
  filename: string,
): Promise<string> {
  const form = new FormData();
  form.append('files', blob, filename);
  const res = await fetch(`${spaceBase}/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Upload to Space failed (${res.status}).`);
  }
  const paths = (await res.json()) as string[];
  if (!Array.isArray(paths) || !paths[0]) {
    throw new Error('Space returned no file path.');
  }
  return paths[0];
}

async function runSingleHfSpace(
  spaceBase: string,
  personBlob: Blob,
  garmentBlob: Blob,
  garmentDescription: string,
): Promise<VtonResponse> {
  const [personPath, garmentPath] = await Promise.all([
    uploadToGradio(spaceBase, personBlob, 'person.jpg'),
    uploadToGradio(spaceBase, garmentBlob, 'garment.png'),
  ]);

  const callRes = await fetch(`${spaceBase}/call/tryon`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [
        {
          background: { path: personPath, meta: { _type: 'gradio.FileData' } },
          layers: [],
          composite: null,
        },
        { path: garmentPath, meta: { _type: 'gradio.FileData' } },
        garmentDescription || 'Studio fashion outfit',
        true,
        false,
        30,
        42,
      ],
    }),
  });

  if (!callRes.ok) {
    const errorClass = classifyHttpStatus(callRes.status);
    return {
      ok: false,
      errorClass,
      retryable: errorClass === 'transient',
      message: `IDM-VTON queue busy (${callRes.status}).`,
    };
  }

  const { event_id } = (await callRes.json()) as { event_id?: string };
  if (!event_id) {
    return {
      ok: false,
      errorClass: 'permanent',
      retryable: false,
      message: 'Missing event_id from HuggingFace Space.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 95000);
  try {
    const sseRes = await fetch(`${spaceBase}/call/tryon/${event_id}`, {
      signal: controller.signal,
    });
    if (!sseRes.ok) {
      return {
        ok: false,
        errorClass: 'transient',
        retryable: true,
        message: `IDM-VTON queue error (${sseRes.status}).`,
      };
    }
    const sseText = await sseRes.text();
    const lines = sseText.split('\n');
    let lastEvent = '';
    for (const line of lines) {
      if (line.startsWith('event:')) {
        lastEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const payload = line.slice(5).trim();
        if (lastEvent === 'error') {
          return {
            ok: false,
            errorClass: 'transient',
            retryable: true,
            message: `Free GPU quota saturated right now (${payload || 'Queue busy'}). Try again or switch to fal.ai.`,
          };
        }
        if (lastEvent === 'complete') {
          const parsed = JSON.parse(payload) as Array<{ url?: string; path?: string }>;
          const outUrl =
            parsed?.[0]?.url ??
            (parsed?.[0]?.path ? `${spaceBase}/file=${parsed[0].path}` : null);
          if (outUrl) {
            return { ok: true, imageUrl: outUrl, provider: 'hf-idm-vton' };
          }
        }
      }
    }
    return {
      ok: false,
      errorClass: 'transient',
      retryable: true,
      message: 'Free IDM-VTON space did not return an image in time.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs free community IDM-VTON across public Gradio mirrors (zero API key).
 */
async function runHfIdmVton(
  personUrl: string,
  garmentUrl: string,
  garmentDescription: string,
): Promise<VtonResponse> {
  try {
    const [personBlob, garmentBlob] = await Promise.all([
      urlToBlob(personUrl),
      urlToBlob(garmentUrl),
    ]);

    let lastErr: VtonResponse = {
      ok: false,
      errorClass: 'transient',
      retryable: true,
      message: 'IDM-VTON spaces unavailable.',
    };
    for (const spaceBase of HF_IDM_VTON_SPACES) {
      try {
        const attempt = await runSingleHfSpace(
          spaceBase,
          personBlob,
          garmentBlob,
          garmentDescription,
        );
        if (attempt.ok) return attempt;
        lastErr = attempt;
      } catch (err) {
        lastErr = {
          ok: false,
          errorClass: 'transient',
          retryable: true,
          message: err instanceof Error ? err.message : 'Space connection error',
        };
      }
    }
    return lastErr;
  } catch (err) {
    return {
      ok: false,
      errorClass: 'transient',
      retryable: true,
      message:
        err instanceof Error
          ? `Could not load source image: ${err.message}`
          : 'Failed to prepare images for AI try-on.',
    };
  }
}

/**
 * Picsart-style Generative Photo VTON adapter.
 * Supports free community IDM-VTON (zero key) and fal.ai FASHN v1.6 / IDM-VTON (BYO key).
 */
export async function runGenerativeVton(
  personDataUrl: string,
  garmentDataUrl: string,
  config: VtonProviderConfig,
  garmentDescription = 'Vietnamese Tet festive outfit',
): Promise<VtonResponse> {
  if (config.provider === 'hf-idm-vton') {
    return runHfIdmVton(personDataUrl, garmentDataUrl, garmentDescription);
  }

  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    return {
      ok: false,
      errorClass: 'critical',
      retryable: false,
      message: 'Cần nhập fal.ai API key (hoặc chọn IDM-VTON Miễn phí).',
    };
  }

  const endpoint =
    config.provider === 'fal-fashn'
      ? 'https://fal.run/fal-ai/fashn/tryon/v1.6'
      : 'https://fal.run/fal-ai/idm-vton';

  const body =
    config.provider === 'fal-fashn'
      ? {
          model_image: personDataUrl,
          garment_image: garmentDataUrl,
          category: 'auto',
          mode: 'balanced',
        }
      : {
          human_image_url: personDataUrl,
          garment_image_url: garmentDataUrl,
          description: garmentDescription,
        };

  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Key ${trimmedKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errorClass = classifyHttpStatus(res.status);
        const detail = await res.text().catch(() => res.statusText);
        if (errorClass === 'transient' && attempt < 2) {
          const delay = 500 * Math.pow(2, attempt) + Math.random() * 200;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        return {
          ok: false,
          errorClass,
          retryable: errorClass === 'transient',
          message:
            errorClass === 'critical'
              ? 'API key không hợp lệ hoặc thiếu quyền (401/403).'
              : `Lỗi VTON API (${res.status}): ${detail.slice(0, 140)}`,
        };
      }

      const json = (await res.json()) as {
        images?: Array<{ url?: string }>;
        image?: { url?: string };
      };
      const imageUrl = json.images?.[0]?.url ?? json.image?.url;
      if (!imageUrl) {
        return {
          ok: false,
          errorClass: 'permanent',
          retryable: false,
          message: 'API không trả về ảnh kết quả.',
        };
      }

      return { ok: true, imageUrl, provider: config.provider };
    } catch (err) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }
      return {
        ok: false,
        errorClass: 'transient',
        retryable: true,
        message: err instanceof Error ? err.message : 'Lỗi kết nối mạng tới fal.ai.',
      };
    }
  }

  return {
    ok: false,
    errorClass: 'transient',
    retryable: true,
    message: 'Hết số lần thử lại khi gọi VTON API.',
  };
}

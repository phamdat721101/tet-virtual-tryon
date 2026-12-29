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

const HF_IDM_VTON_BASE = 'https://yisol-idm-vton.hf.space';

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

async function uploadToGradio(blob: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append('files', blob, filename);
  const res = await fetch(`${HF_IDM_VTON_BASE}/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Upload tới HuggingFace Space thất bại (${res.status}).`);
  }
  const paths = (await res.json()) as string[];
  if (!Array.isArray(paths) || !paths[0]) {
    throw new Error('HuggingFace Space không trả về đường dẫn file.');
  }
  return paths[0];
}

/**
 * Runs free community IDM-VTON via yisol/IDM-VTON HuggingFace Gradio Space (zero API key).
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
    const [personPath, garmentPath] = await Promise.all([
      uploadToGradio(personBlob, 'person.jpg'),
      uploadToGradio(garmentBlob, 'garment.png'),
    ]);

    const callRes = await fetch(`${HF_IDM_VTON_BASE}/call/tryon`, {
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
          garmentDescription || 'Vietnamese Tet festive outfit',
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
        message: `IDM-VTON miễn phí đang bận (${callRes.status}). Hãy thử lại sau hoặc dùng fal.ai key.`,
      };
    }

    const { event_id } = (await callRes.json()) as { event_id?: string };
    if (!event_id) {
      return {
        ok: false,
        errorClass: 'permanent',
        retryable: false,
        message: 'Không nhận được mã tác vụ từ HuggingFace Space.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 95000);
    try {
      const sseRes = await fetch(`${HF_IDM_VTON_BASE}/call/tryon/${event_id}`, {
        signal: controller.signal,
      });
      if (!sseRes.ok) {
        return {
          ok: false,
          errorClass: 'transient',
          retryable: true,
          message: `Hàng đợi IDM-VTON báo lỗi (${sseRes.status}).`,
        };
      }
      const sseText = await sseRes.text();
      // Gradio SSE emits `event: complete\ndata: [...]` or `event: error\ndata: ...`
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
              message: `HuggingFace Space hết hạn mức GPU miễn phí lúc này (${payload || 'Queue busy'}). Thử lại hoặc nhập fal.ai key.`,
            };
          }
          if (lastEvent === 'complete') {
            const parsed = JSON.parse(payload) as Array<{ url?: string; path?: string }>;
            const outUrl =
              parsed?.[0]?.url ??
              (parsed?.[0]?.path ? `${HF_IDM_VTON_BASE}/file=${parsed[0].path}` : null);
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
        message: 'IDM-VTON miễn phí chưa trả về ảnh kịp thời (ZeroGPU quota).',
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      errorClass: 'transient',
      retryable: true,
      message:
        err instanceof Error
          ? `Không kết nối được IDM-VTON miễn phí: ${err.message}`
          : 'Lỗi kết nối HuggingFace IDM-VTON.',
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

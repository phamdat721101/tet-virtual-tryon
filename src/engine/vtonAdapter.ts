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

function classifyHttpStatus(status: number): ErrorClass {
  if (status === 401 || status === 403) return 'critical';
  if (status === 429 || status >= 500) return 'transient';
  return 'permanent';
}

/**
 * Optional Generative Photo VTON adapter (BYO fal.ai key).
 * Uses explicit error classification + bounded retry with exponential jitter.
 */
export async function runGenerativeVton(
  personDataUrl: string,
  garmentDataUrl: string,
  config: VtonProviderConfig,
): Promise<VtonResponse> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    return {
      ok: false,
      errorClass: 'critical',
      retryable: false,
      message: 'Cần nhập fal.ai API key để chạy AI Diffusion Try-On.',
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
          description: 'Vietnamese Tet festive outfit',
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

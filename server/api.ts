import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

function formatApiError(err: any): { statusCode: number; message: string } {
  let rawStr = '';
  if (err && typeof err === 'object') {
    if (typeof err.message === 'string') rawStr = err.message;
    else if (typeof err.error === 'string') rawStr = err.error;
    else rawStr = JSON.stringify(err);
  } else {
    rawStr = String(err || '');
  }

  // Parse inner JSON if error message itself is a serialized JSON object from Google SDK
  try {
    const parsed = JSON.parse(rawStr);
    if (parsed && typeof parsed === 'object') {
      if (parsed.error && typeof parsed.error.message === 'string') {
        rawStr = parsed.error.message;
      } else if (typeof parsed.message === 'string') {
        rawStr = parsed.message;
      }
    }
  } catch {}

  const lower = rawStr.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('401') ||
    lower.includes('permission_denied')
  ) {
    return {
      statusCode: 403,
      message: '[INVALID_API_KEY] Gemini API Key không hợp lệ hoặc đã bị khóa. Vui lòng kiểm tra lại trong phần Cài Đặt.',
    };
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit')
  ) {
    return {
      statusCode: 429,
      message: '[QUOTA_EXHAUSTED] Hạn ngạch yêu cầu miễn phí trong ngày của Gemini API đã đạt giới hạn. Bạn có thể nhập thêm Gemini API Key riêng trong mục Cài Đặt để tiếp tục sử dụng ngay.',
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable')
  ) {
    return {
      statusCode: 503,
      message: '[SERVICE_UNAVAILABLE] Máy chủ AI Google đang chịu tải cao (Lỗi 503 - High Demand). Hệ thống đã tự động thử các mô hình dự phòng nhưng tất cả đều đang bận. Vui lòng bấm "Thử Lại" sau vài giây hoặc đổi mô hình/nhập API Key riêng trong Cài Đặt.',
    };
  }

  return {
    statusCode: 500,
    message: rawStr || 'Không thể kết nối tới mô hình AI. Vui lòng thử lại sau.',
  };
}

interface ReasoningCandidate {
  model: string;
  thinkingLevel: ThinkingLevel;
  label: string;
  timeoutMs: number;
}

export function formatModelDisplayName(model: string): string {
  if (model === 'auto-reasoning') return 'Tự động ưu tiên suy luận cao';
  if (model === 'gemini-4-hydrogen') return 'Gemini 4 Hydrogen';
  if (model === 'gemini-3.5-flash-lite') return 'Gemini 3.5 Flash Lite';
  return model;
}

function normalizeThinkingLevel(raw?: string): 'XHIGH' | 'HIGH' | 'MEDIUM' | 'LOW' {
  const upper = String(raw || '').toUpperCase().trim();
  if (upper === 'LOW' || upper === 'MEDIUM' || upper === 'HIGH' || upper === 'XHIGH') {
    return upper;
  }
  return 'XHIGH';
}

function toSdkThinkingLevel(level: 'XHIGH' | 'HIGH' | 'MEDIUM' | 'LOW', model: string): ThinkingLevel {
  // gemini-3.5-flash-lite không hỗ trợ XHIGH -> tự hạ xuống HIGH
  if (model === 'gemini-3.5-flash-lite' && level === 'XHIGH') {
    return ThinkingLevel.HIGH;
  }
  if (level === 'XHIGH') return ThinkingLevel.XHIGH;
  if (level === 'HIGH') return ThinkingLevel.HIGH;
  if (level === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

function reasoningLevelVi(level: ThinkingLevel): string {
  if (level === ThinkingLevel.XHIGH) return 'Suy luận cực sâu (XHIGH)';
  if (level === ThinkingLevel.HIGH) return 'Suy luận cao (HIGH)';
  if (level === ThinkingLevel.MEDIUM) return 'Suy luận cân bằng (MEDIUM)';
  return 'Tốc độ nhanh (LOW)';
}

function getTimeoutForTier(model: string, level: ThinkingLevel): number {
  if (model === 'gemini-4-hydrogen') {
    if (level === ThinkingLevel.XHIGH) return 75000;
    if (level === ThinkingLevel.HIGH) return 55000;
    if (level === ThinkingLevel.MEDIUM) return 45000;
    return 35000;
  }
  if (level === ThinkingLevel.HIGH) return 45000;
  return 35000;
}

/**
 * Xây dựng chuỗi ứng viên AI ưu tiên mô hình suy luận sâu trước,
 * chỉ tự động hạ bậc hoặc chuyển mô hình dự phòng khi gặp lỗi / bận / quá thời gian.
 */
function buildReasoningCandidateChain(
  requestedModelRaw?: string,
  preferredReasoningRaw?: string
): ReasoningCandidate[] {
  const requested = typeof requestedModelRaw === 'string' ? requestedModelRaw.trim() : '';
  const prefLevel = normalizeThinkingLevel(preferredReasoningRaw);

  // Chuẩn hóa các mã mô hình cũ hoặc không hợp lệ về chế độ tự động ưu tiên suy luận cao
  const isValidDirectModel =
    requested === 'gemini-4-hydrogen' || requested === 'gemini-3.5-flash-lite';
  const mode = isValidDirectModel ? requested : 'auto-reasoning';

  const chain: ReasoningCandidate[] = [];
  const pushUnique = (model: string, level: ThinkingLevel) => {
    if (!chain.some((c) => c.model === model && c.thinkingLevel === level)) {
      chain.push({
        model,
        thinkingLevel: level,
        label: `${formatModelDisplayName(model)} • ${reasoningLevelVi(level)}`,
        timeoutMs: getTimeoutForTier(model, level),
      });
    }
  };

  if (mode === 'gemini-3.5-flash-lite') {
    const primaryLvl = toSdkThinkingLevel(prefLevel, 'gemini-3.5-flash-lite');
    pushUnique('gemini-3.5-flash-lite', primaryLvl);
    pushUnique('gemini-3.5-flash-lite', ThinkingLevel.HIGH);
    pushUnique('gemini-4-hydrogen', ThinkingLevel.HIGH);
    pushUnique('gemini-3.5-flash-lite', ThinkingLevel.LOW);
  } else {
    // 'auto-reasoning' hoặc 'gemini-4-hydrogen': luôn ưu tiên suy luận cao trước
    const primaryLvl = toSdkThinkingLevel(prefLevel, 'gemini-4-hydrogen');
    pushUnique('gemini-4-hydrogen', primaryLvl);
    if (primaryLvl === ThinkingLevel.XHIGH) {
      pushUnique('gemini-4-hydrogen', ThinkingLevel.HIGH);
    }
    pushUnique('gemini-4-hydrogen', ThinkingLevel.MEDIUM);
    pushUnique('gemini-3.5-flash-lite', ThinkingLevel.HIGH);
    pushUnique('gemini-3.5-flash-lite', ThinkingLevel.LOW);
  }

  return chain;
}

export function registerExamRoutes(app: express.Express) {
  // 1. Gemini AI Generation Proxy Endpoint (Supports JSON and Streaming SSE)
  app.post('/api/gemini/generate', async (req: Request, res: Response) => {
    const isStream = req.body?.stream === true || (req.headers['accept'] && req.headers['accept'].includes('text/event-stream'));

    const sendSseEvent = (event: string, data: any) => {
      if (isStream && !res.writableEnded) {
        try {
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        } catch {}
      }
    };

    if (isStream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
    }

    try {
      const {
        prompt,
        systemInstruction,
        responseMimeType,
        responseSchema,
        customApiKey,
        model,
        reasoningLevel,
        images,
      } = req.body;

      if (!prompt) {
        if (isStream) {
          sendSseEvent('error', { error: 'Nội dung yêu cầu (prompt) không được để trống.' });
          res.end();
          return;
        }
        return res.status(400).json({
          error: 'Nội dung yêu cầu (prompt) không được để trống.',
        });
      }

      function cleanKey(k?: any): string {
        if (!k || typeof k !== 'string') return '';
        let cleaned = k.replace(/[\u200B-\u200D\uFEFF\u00A0\u180E\u2000-\u200A\u202F\u205F\u3000]/g, '').trim();
        const match = cleaned.match(/(?:AIzaSy[A-Za-z0-9_-]{33}|AQ\.[A-Za-z0-9_.-]+)/);
        if (match) return match[0];
        return cleaned.replace(/[^\x20-\x7E]/g, '').trim();
      }

      const userKey = cleanKey(customApiKey) || cleanKey(req.headers['x-custom-api-key']);
      const systemKey = cleanKey(process.env.GEMINI_API_KEY);
      const apiKey = userKey || systemKey;

      if (!apiKey) {
        const noKeyMsg = '[NO_API_KEY] Chưa cấu hình Gemini API Key. Vui lòng nhập API Key để tiếp tục.';
        if (isStream) {
          sendSseEvent('error', { error: noKeyMsg });
          res.end();
          return;
        }
        return res.status(400).json({
          error: noKeyMsg,
        });
      }

      const candidateChain = buildReasoningCandidateChain(model, reasoningLevel);
      const primaryCandidate = candidateChain[0];

      let lastError: any = null;

      // Duyệt chuỗi ưu tiên từ suy luận sâu nhất -> suy luận chuẩn -> mô hình dự phòng nhanh
      for (let pass = 1; pass <= 2; pass++) {
        for (let idx = 0; idx < candidateChain.length; idx++) {
          const candidate = candidateChain[idx];
          const currentModel = candidate.model;
          const timeoutMs = candidate.timeoutMs;

          sendSseEvent('status', {
            message: `Đang suy luận toán học với ${candidate.label}...`,
            model: currentModel,
            reasoningLevel: candidate.thinkingLevel,
            pass,
          });

          let timer: NodeJS.Timeout | null = null;
          try {
            const ai = new GoogleGenAI({
              apiKey,
              httpOptions: {
                headers: {
                  'User-Agent': 'aistudio-build',
                },
              },
            });

            // Không truyền temperature/topP/topK/thinkingBudget trên dòng Gemini 4 theo khuyến nghị SDK
            // Không đặt maxOutputTokens quá thấp vì bao gồm cả token suy luận (thinking tokens)
            const config: any = {
              thinkingConfig: {
                thinkingLevel: candidate.thinkingLevel,
              },
            };

            if (systemInstruction) config.systemInstruction = systemInstruction;
            if (responseMimeType) config.responseMimeType = responseMimeType;
            if (responseSchema) config.responseSchema = responseSchema;

            let contents: any = prompt;
            if (Array.isArray(images) && images.length > 0) {
              const parts: any[] = [];
              for (const imgUrl of images) {
                if (typeof imgUrl === 'string' && imgUrl.startsWith('data:')) {
                  const match = imgUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
                  if (match) {
                    parts.push({
                      inlineData: {
                        mimeType: match[1],
                        data: match[2],
                      },
                    });
                  }
                }
              }
              parts.push({ text: prompt });
              contents = parts;
            }

            const timeoutPromise = new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                reject(
                  new Error(
                    `[TIMEOUT] Mô hình ${candidate.label} phản hồi quá ${Math.round(
                      timeoutMs / 1000
                    )}s`
                  )
                );
              }, timeoutMs);
            });

            const response = await Promise.race([
              ai.models.generateContent({
                model: currentModel,
                contents,
                config,
              }),
              timeoutPromise,
            ]);

            if (timer) clearTimeout(timer);

            const responseText = response.text || '';
            if (responseText) {
              const wasFallback =
                currentModel !== primaryCandidate.model ||
                candidate.thinkingLevel !== primaryCandidate.thinkingLevel;

              sendSseEvent('complete', {
                text: responseText,
                modelUsed: currentModel,
                modelLabel: candidate.label,
                reasoningUsed: candidate.thinkingLevel,
                wasFallback,
                requestedModel: primaryCandidate.model,
              });

              if (isStream) {
                res.end();
                return;
              }

              return res.json({
                text: responseText,
                modelUsed: currentModel,
                modelLabel: candidate.label,
                reasoningUsed: candidate.thinkingLevel,
                wasFallback,
                requestedModel: primaryCandidate.model,
              });
            }
          } catch (err: any) {
            if (timer) clearTimeout(timer);
            lastError = err;
            const formatted = formatApiError(err);
            console.warn(
              `[Gemini Proxy] Lỗi với ${candidate.label} (vòng ${pass}):`,
              formatted.message.slice(0, 180)
            );

            // Nếu API key sai hoàn toàn thì dừng ngay
            if (formatted.statusCode === 403) {
              if (isStream) {
                sendSseEvent('error', { error: formatted.message });
                res.end();
                return;
              }
              return res.status(403).json({ error: formatted.message });
            }

            // Chuyển sang bậc tiếp theo trong chuỗi suy luận ưu tiên
            const nextCandidate = candidateChain[idx + 1] || candidateChain[0];
            sendSseEvent('status', {
              message: `${candidate.label} tạm bận hoặc vượt thời gian. Đang tự động chuyển sang ${nextCandidate.label}...`,
              model: nextCandidate.model,
              reasoningLevel: nextCandidate.thinkingLevel,
              previousModel: currentModel,
              isSwitching: true,
            });
          }
        }

        // Chờ 1 giây trước khi thử vòng 2 nếu cả chuỗi gặp lỗi tạm thời
        if (pass < 2) {
          await new Promise((r) => setTimeout(r, 1000));
        }
      }

      console.error('[Gemini Proxy] Tất cả các mô hình dự phòng đều thất bại:', lastError?.message || lastError);
      const finalFormatted = formatApiError(lastError);

      if (isStream) {
        sendSseEvent('error', { error: finalFormatted.message });
        res.end();
        return;
      }

      return res.status(finalFormatted.statusCode).json({
        error: finalFormatted.message,
      });
    } catch (err: any) {
      console.error('Server generate error:', err);
      const formatted = formatApiError(err);
      if (isStream) {
        sendSseEvent('error', { error: formatted.message });
        res.end();
        return;
      }
      return res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  // 2. Cached Same-Origin Proxy for GeoGebra Web SDK & Assets (/api/geogebra/apps/*)
  const geogebraCache = new Map<string, { body: Buffer; contentType: string; cachedAt: number }>();
  const GEOGEBRA_CACHE_MAX_ENTRIES = 80;
  const GEOGEBRA_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

  const inferGeoGebraMimeType = (subpath: string, upstreamMime?: string | null): string => {
    const cleanPath = subpath.split('?')[0].toLowerCase();
    if (cleanPath.endsWith('.js')) return 'application/javascript; charset=utf-8';
    if (cleanPath.endsWith('.css')) return 'text/css; charset=utf-8';
    if (cleanPath.endsWith('.html') || cleanPath.endsWith('.htm')) return 'text/html; charset=utf-8';
    if (cleanPath.endsWith('.wasm')) return 'application/wasm';
    if (cleanPath.endsWith('.woff2')) return 'font/woff2';
    if (cleanPath.endsWith('.woff')) return 'font/woff';
    if (cleanPath.endsWith('.ttf')) return 'font/ttf';
    if (cleanPath.endsWith('.svg')) return 'image/svg+xml';
    if (cleanPath.endsWith('.png')) return 'image/png';
    if (cleanPath.endsWith('.gif')) return 'image/gif';
    if (cleanPath.endsWith('.json')) return 'application/json; charset=utf-8';
    return upstreamMime || 'application/octet-stream';
  };

  app.get('/api/geogebra/apps/*', async (req: Request, res: Response) => {
    const rawSubpath = String((req.params as any)[0] || '').replace(/^\/+/, '');
    if (!rawSubpath || rawSubpath.includes('..') || rawSubpath.includes('://')) {
      return res.status(400).json({ error: 'Đường dẫn GeoGebra không hợp lệ.' });
    }

    const cacheKey = rawSubpath;
    const now = Date.now();
    const cached = geogebraCache.get(cacheKey);
    if (cached && now - cached.cachedAt < GEOGEBRA_CACHE_TTL_MS) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.status(200).send(cached.body);
    }

    const upstreamOrigins = [
      `https://www.geogebra.org/apps/${rawSubpath}`,
      `https://cdn.geogebra.org/apps/${rawSubpath}`,
    ];

    for (const upstreamUrl of upstreamOrigins) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const upstreamRes = await fetch(upstreamUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; AITestGeneratorPro/1.0)',
            Accept: '*/*',
          },
        });
        clearTimeout(timeout);

        if (!upstreamRes.ok) {
          continue;
        }

        const arrayBuf = await upstreamRes.arrayBuffer();
        let body = Buffer.from(arrayBuf);
        const contentType = inferGeoGebraMimeType(rawSubpath, upstreamRes.headers.get('content-type'));

        // Rewrite codebase URLs inside deployggb.js to use same-origin proxy (preserving http:// check)
        if (rawSubpath === 'deployggb.js') {
          const jsCode = body
            .toString('utf8')
            .replace(
              /"https?:\/\/(?:www|cdn)\.geogebra\.org\/apps\/([^"]*)"/g,
              '(window.location.origin+"/api/geogebra/apps/$1")'
            );
          body = Buffer.from(jsCode, 'utf8');
        }

        if (geogebraCache.size >= GEOGEBRA_CACHE_MAX_ENTRIES) {
          const oldestKey = geogebraCache.keys().next().value;
          if (oldestKey) geogebraCache.delete(oldestKey);
        }
        geogebraCache.set(cacheKey, { body, contentType, cachedAt: now });

        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).send(body);
      } catch {
        clearTimeout(timeout);
      }
    }

    return res.status(502).json({
      error: 'Không thể tải tài nguyên GeoGebra từ máy chủ gốc.',
    });
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      app: 'AI Test Generator Pro',
      hasKey: !!process.env.GEMINI_API_KEY,
    });
  });
}


/* =========================================================
   DAILY WORD — SHARED BIBLE SERVICE
   File: js/bible/bible-service.js

   Standard Web-API JavaScript (works identically in browser
   ES modules and Cloudflare Pages Functions / Workers).
   ========================================================= */

import {
  isLocalFirstBibleId,
  isBollsBibleId,
  hasLocalBibleSupport,
  resolveLocalBibleRequest,
  resolveBollsBibleRequest,
} from './local-bible.js';

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_CACHE_SIZE = 200;
const DEFAULT_UPSTREAM_TIMEOUT_MS = 3500;
const DEFAULT_UPSTREAM_COOLDOWN_MS = 60 * 1000;

export class BibleRequestError extends Error {
  constructor(message, status = 400, payload = null) {
    super(message);
    this.name = 'BibleRequestError';
    this.status = status;
    this.payload = payload;
  }
}

function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

export function isValidBibleResponse(payload, data) {
  if (!data || typeof data !== 'object') return false;
  const action = String(payload?.action || '').trim().toLowerCase();
  if (action === 'books' || action === 'chapters') {
    return Array.isArray(data.data) && data.data.length > 0;
  }
  if (action === 'chapter') {
    const ch = data.data?.id ? data.data : data.data?.chapter || data.data;
    return Boolean(ch && typeof ch.content === 'string' && ch.content.trim().length > 0);
  }
  return true;
}

export async function enrichUpstreamChapterHeadings(payload, data, loadDataset) {
  try {
    if (String(payload?.action || '').trim().toLowerCase() !== 'chapter') return data;
    const ch = data?.data?.id ? data.data : data?.data?.chapter || data?.data;
    const content = typeof ch?.content === 'string' ? ch.content : '';
    if (!content) return data;

    const hasHeading = /(?:<h[1-4]\b|class=["'][^"']*\b(?:s[1-4]?|ms[1-3]?|mt[1-4]?|bible-section-heading)\b)/i.test(content);
    if (hasHeading) return data;

    const structMap = await loadDataset('structure_en');
    const structEntry = structMap?.[String(ch.id || payload.chapterId || '').trim().toUpperCase()];
    const firstHeading = structEntry?.h?.['1'] || (structEntry?.h ? Object.values(structEntry.h)[0] : '');
    if (!firstHeading) return data;

    const esc = String(firstHeading)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    ch.content = `<h3 class="bible-section-heading">${esc}</h3>\n${content}`;
  } catch {
    // Non-fatal; return original upstream payload.
  }
  return data;
}

export function createBibleRequestHandler({
  loadDataset,
  supabaseUrl,
  supabaseKey,
  fetchFn = fetch,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  maxCacheSize = DEFAULT_MAX_CACHE_SIZE,
  upstreamTimeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
  upstreamCooldownMs = DEFAULT_UPSTREAM_COOLDOWN_MS,
}) {
  const bibleCache = new Map();
  let upstreamDownUntil = 0;

  function cacheResult(key, data) {
    if (bibleCache.size >= maxCacheSize) bibleCache.clear();
    bibleCache.set(key, { data, expiresAt: Date.now() + cacheTtlMs });
  }

  async function tryLocalFallback(payload) {
    if (!hasLocalBibleSupport(payload?.bibleId)) return null;
    try {
      return await resolveLocalBibleRequest(payload, loadDataset, { isFallback: true });
    } catch {
      return null;
    }
  }

  return async function handleBibleRequest(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BibleRequestError('Invalid Bible request payload.', 400);
    }

    // Serve public-domain & self-hosted Bibles locally with zero external API calls.
    if (isLocalFirstBibleId(payload.bibleId)) {
      try {
        return await resolveLocalBibleRequest(payload, loadDataset);
      } catch (error) {
        throw new BibleRequestError(error?.message || 'Unable to load Bible content.', 400);
      }
    }

    const cacheKey = JSON.stringify(payload);
    const cached = bibleCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    if (isBollsBibleId(payload.bibleId)) {
      try {
        const bollsResult = await resolveBollsBibleRequest(payload, loadDataset, fetchFn);
        cacheResult(cacheKey, bollsResult);
        return bollsResult;
      } catch {
        try {
          return await resolveLocalBibleRequest(payload, loadDataset, { isFallback: true });
        } catch (error) {
          throw new BibleRequestError(error?.message || 'Unable to load Bible content.', 400);
        }
      }
    }

    if (Date.now() < upstreamDownUntil) {
      const fallbackData = await tryLocalFallback(payload);
      if (fallbackData) return fallbackData;
    }

    try {
      const upstream = await fetchFn(`${supabaseUrl}/functions/v1/bible`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: createTimeoutSignal(upstreamTimeoutMs),
      });

      const text = await upstream.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        upstreamDownUntil = Date.now() + upstreamCooldownMs;
        const fallbackData = await tryLocalFallback(payload);
        if (fallbackData) return fallbackData;
        throw new BibleRequestError('The Bible service returned an invalid response.', 502);
      }

      if (upstream.ok && isValidBibleResponse(payload, data)) {
        await enrichUpstreamChapterHeadings(payload, data, loadDataset);
        cacheResult(cacheKey, data);
        return data;
      }

      upstreamDownUntil = Date.now() + upstreamCooldownMs;
      const fallbackData = await tryLocalFallback(payload);
      if (fallbackData) return fallbackData;

      throw new BibleRequestError(
        data?.error || data?.message || 'Unable to retrieve Bible content.',
        upstream.status || 502,
        data
      );
    } catch (error) {
      if (error instanceof BibleRequestError) {
        throw error;
      }
      upstreamDownUntil = Date.now() + upstreamCooldownMs;
      const fallbackData = await tryLocalFallback(payload);
      if (fallbackData) return fallbackData;
      throw new BibleRequestError(error?.message || 'Unable to reach Bible service.', 502);
    }
  };
}

/* =========================================================
   DAILY WORD — BIBLE API MODULE
   File: js/bible/api.js
   ========================================================= */

import {
  SUPABASE_URL,
  SUPABASE_KEY
} from '../config.js';
import {
  isLocalFirstBibleId,
  isBollsBibleId,
  hasLocalBibleSupport,
  loadBrowserBibleDataset
} from './local-bible.js';
import { createBibleRequestHandler } from './bible-service.js';


/* =========================================================
   BIBLE API REQUEST
   Uses bundled local Bibles directly for local translations,
   Cloudflare Pages Function (/api/bible) when present, and
   standard browser JS fallback (Bolls, Supabase, and bundled
   public-domain Bibles) on any static host.
   ========================================================= */

let proxyUnavailable =
  typeof location !== 'undefined' && location.protocol === 'file:';

const directBibleRequest = createBibleRequestHandler({
  loadDataset: loadBrowserBibleDataset,
  supabaseUrl: SUPABASE_URL,
  supabaseKey: SUPABASE_KEY,
});

export async function bibleRequest(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid Bible request payload.');
  }

  // Local-first and CORS-enabled Bolls translations load directly in browser.
  if (isLocalFirstBibleId(payload.bibleId) || isBollsBibleId(payload.bibleId)) {
    return directBibleRequest(payload);
  }

  if (!proxyUnavailable) {
    try {
      const proxyResponse = await fetch('/api/bible', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (
        proxyResponse.status === 404 ||
        proxyResponse.status === 405 ||
        proxyResponse.status === 501
      ) {
        proxyUnavailable = true;
      } else {
        const result = await proxyResponse.json();
        if (proxyResponse.ok) {
          return result;
        }
        if (!hasLocalBibleSupport(payload.bibleId)) {
          throw new Error(
            result?.error ||
            result?.message ||
            'Unable to retrieve Bible content.'
          );
        }
      }
    } catch {
      // Proxy unavailable or failed; fall through to direct browser handler.
    }
  }

  return directBibleRequest(payload);
}


/* =========================================================
   EXTRACT ARRAY RESPONSES
   ========================================================= */

export function responseArray(result) {

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  if (Array.isArray(result?.data?.books)) {
    return result.data.books;
  }

  if (Array.isArray(result?.data?.chapters)) {
    return result.data.chapters;
  }

  if (Array.isArray(result?.books)) {
    return result.books;
  }

  return [];

}


/* =========================================================
   EXTRACT OBJECT RESPONSES
   ========================================================= */

export function responseObject(result) {

  return result?.data?.id
    ? result.data
    : result?.data?.chapter ||
      result?.data ||
      result;

}

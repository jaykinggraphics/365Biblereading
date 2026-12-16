import { SUPABASE_URL, SUPABASE_KEY } from '../../js/config.js';
import {
  BibleRequestError,
  createBibleRequestHandler,
} from '../../js/bible/bible-service.js';

const edgeDatasetCache = new Map();
const activeHandlers = new WeakMap();

function loadEdgeBibleDataset(slug, env, requestUrl) {
  if (edgeDatasetCache.has(slug)) {
    return edgeDatasetCache.get(slug);
  }

  const assetUrl = new URL(`/data/bible/${encodeURIComponent(slug)}.json`, requestUrl);
  const fetchAsset = env?.ASSETS?.fetch
    ? () => env.ASSETS.fetch(new Request(assetUrl.toString()))
    : () => fetch(assetUrl.toString());

  const promise = fetchAsset()
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Unable to load Bible dataset (${slug}).`);
      }
      return response.json();
    })
    .catch((error) => {
      edgeDatasetCache.delete(slug);
      throw error;
    });

  edgeDatasetCache.set(slug, promise);
  return promise;
}

function getRequestHandler(env, requestUrl) {
  let handler = activeHandlers.get(env || globalThis);
  if (!handler) {
    handler = createBibleRequestHandler({
      loadDataset: (slug) => loadEdgeBibleDataset(slug, env, requestUrl),
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_KEY,
    });
    activeHandlers.set(env || globalThis, handler);
  }
  return handler;
}

export async function onRequestPost(context) {
  let payload;
  try {
    payload = await context.request.json();
  } catch {
    return Response.json(
      { error: 'Invalid Bible request payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const handleBibleRequest = getRequestHandler(context.env, context.request.url);
    const result = await handleBibleRequest(payload);
    return Response.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof BibleRequestError) {
      return Response.json(
        error.payload || { error: error.message },
        { status: error.status || 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return Response.json(
      { error: error?.message || 'Unable to retrieve Bible content.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

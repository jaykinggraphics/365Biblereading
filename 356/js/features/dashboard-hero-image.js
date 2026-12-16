import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { getSupabase } from '../supabase.js';

const DEFAULT_DASHBOARD_HERO = 'https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1200&auto=format&fit=crop&q=85';
const SETTING_KEYS = ['dashboard_hero_image_url', 'dashboard_hero_image_meta'];

function normalizeMeta(raw) {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const x = Number(value && value.x);
    const y = Number(value && value.y);
    const scale = Number(value && value.scale);
    return {
      x: Math.max(0, Math.min(100, Number.isFinite(x) ? x : 50)),
      y: Math.max(0, Math.min(100, Number.isFinite(y) ? y : 50)),
      scale: Math.max(1, Math.min(2, Number.isFinite(scale) ? scale : 1))
    };
  } catch {
    return { x: 50, y: 50, scale: 1 };
  }
}

async function fetchDashboardSettingsViaRest() {
  const keysQuery = SETTING_KEYS.map(encodeURIComponent).join(',');
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/daily_word_site_settings?select=setting_key,setting_value&setting_key=in.(${keysQuery})`,
    {
      cache: 'no-store',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`
      }
    }
  );
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const rows = await response.json();
  return new Map((Array.isArray(rows) ? rows : []).map(row => [row.setting_key, row.setting_value]));
}

async function startDashboardHeroImage() {
  const layer = document.querySelector('.hero-image');
  if (!layer) return;

  let supabase;
  let channel;
  let refreshInProgress = false;
  let refreshQueued = false;
  let lastAppliedSignature = '';

  function applySettings(values) {
    const url = String(values.get('dashboard_hero_image_url') || '').trim() || DEFAULT_DASHBOARD_HERO;
    const meta = normalizeMeta(values.get('dashboard_hero_image_meta'));
    const signature = JSON.stringify({ url, meta });

    if (signature === lastAppliedSignature) return;
    lastAppliedSignature = signature;

    const safeUrl = url.replace(/["\\\r\n]/g, '');
    layer.style.backgroundImage = `linear-gradient(90deg,rgba(83,35,8,.94),rgba(65,28,8,.72) 55%,rgba(35,15,7,.52)),url("${safeUrl}")`;
    layer.style.backgroundPosition = `${meta.x}% ${meta.y}%`;
    layer.style.backgroundSize = 'cover';
    layer.style.transformOrigin = `${meta.x}% ${meta.y}%`;
    layer.style.transform = meta.scale > 1 ? `scale(${meta.scale})` : '';
  }

  async function refreshSettings() {
    if (refreshInProgress) {
      refreshQueued = true;
      return;
    }

    refreshInProgress = true;
    try {
      let values;
      try {
        values = await fetchDashboardSettingsViaRest();
      } catch (restError) {
        if (!supabase) supabase = await getSupabase();
        const { data, error } = await supabase
          .from('daily_word_site_settings')
          .select('setting_key,setting_value')
          .in('setting_key', SETTING_KEYS);
        if (error) throw error || restError;
        values = new Map((data || []).map(row => [row.setting_key, row.setting_value]));
      }
      applySettings(values);
    } catch (error) {
      console.warn('Dashboard hero image settings could not be refreshed.', error);
      if (!lastAppliedSignature) {
        applySettings(new Map());
      }
    } finally {
      refreshInProgress = false;
      if (refreshQueued) {
        refreshQueued = false;
        refreshSettings();
      }
    }
  }

  // Fetch immediately via REST without waiting for the Supabase CDN bundle.
  await refreshSettings();

  try {
    supabase = await getSupabase();

    // Apply changes immediately when an administrator publishes a new image or framing.
    channel = supabase
      .channel('dashboard-hero-image-live')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'daily_word_site_settings'
      }, payload => {
        const changedKey = payload && payload.new && payload.new.setting_key;
        const removedKey = payload && payload.old && payload.old.setting_key;
        if (SETTING_KEYS.includes(changedKey) || SETTING_KEYS.includes(removedKey)) {
          refreshSettings();
        }
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') refreshSettings();
      });

    // Fallback for browsers that suspend realtime connections in background tabs.
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshSettings();
    };
    window.addEventListener('focus', refreshSettings);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const refreshInterval = window.setInterval(refreshSettings, 15000);

    // Keep a reference for cleanup if this script is ever re-initialized.
    window.__dwDashboardHeroCleanup = () => {
      window.removeEventListener('focus', refreshSettings);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.clearInterval(refreshInterval);
      if (channel) supabase.removeChannel(channel);
    };
  } catch (error) {
    console.warn('Dashboard hero image realtime updates could not start.', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startDashboardHeroImage, { once: true });
} else {
  startDashboardHeroImage();
}

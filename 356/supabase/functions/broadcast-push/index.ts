import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const publicKey = Deno.env.get("VAPID_PUBLIC_KEY")!;
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY")!;
const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";
const cronSecret = Deno.env.get("PUSH_CRON_SECRET") || "";
const firebaseServiceAccountJson = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "";

webpush.setVapidDetails(subject, publicKey, privateKey);

let cachedFcmAccessToken = "";
let cachedFcmAccessTokenExpiry = 0;

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function getFcmAccessToken(): Promise<{ token: string; projectId: string }> {
  if (!firebaseServiceAccountJson) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured in Supabase Edge Function secrets.");
  }
  const account = JSON.parse(firebaseServiceAccountJson);
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error("Firebase service-account JSON is missing project_id, client_email, or private_key.");
  }
  if (cachedFcmAccessToken && cachedFcmAccessTokenExpiry > Date.now() + 60_000) {
    return { token: cachedFcmAccessToken, projectId: account.project_id };
  }

  const now = Math.floor(Date.now() / 1000);
  const unsigned = [
    base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    base64Url(JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })),
  ].join(".");
  const pem = String(account.private_key).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const keyBytes = Uint8Array.from(atob(pem), (char) => char.charCodeAt(0));
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    signingKey,
    new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + base64Url(signature);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Firebase OAuth token request failed: " + JSON.stringify(tokenData).slice(0, 700));
  }
  cachedFcmAccessToken = String(tokenData.access_token);
  cachedFcmAccessTokenExpiry = Date.now() + Number(tokenData.expires_in || 3600) * 1000;
  return { token: cachedFcmAccessToken, projectId: account.project_id };
}

async function sendFcmMessage(token: string, payload: Record<string, unknown>, accessToken: string, projectId: string) {
  const title = String(payload.title || "Daily Word — 365 Bible Reading");
  const body = String(payload.body || "");
  const displayOnly = payload.displayOnly === true || payload.clickAction === "none";
  const pushTag = String(payload.tag || ("daily-word-" + crypto.randomUUID()));
  const data = {
    url: displayOnly ? "" : String(payload.url || "/"),
    clickAction: displayOnly ? "none" : "open",
    displayOnly: displayOnly ? "true" : "false",
    tag: pushTag,
  };
  const androidNotification: Record<string, unknown> = {
    channel_id: "daily_word_updates",
    tag: pushTag,
    notification_priority: "PRIORITY_HIGH",
    default_sound: true,
    default_vibrate_timings: true,
  };
  const fcmNotification: Record<string, unknown> = {
    title,
    body,
    ...(payload.image ? { image: String(payload.image) } : {}),
  };
  const response = await fetch(
    "https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token,
          notification: fcmNotification,
          data: {
            title,
            body,
            url: data.url,
            clickAction: data.clickAction,
            displayOnly: data.displayOnly,
            tag: data.tag,
            ...(payload.image ? { image: String(payload.image) } : {}),
          },
          android: {
            priority: "HIGH",
            notification: androidNotification,
          },
        },
      }),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = (result && result.error) || {};
    const details = Array.isArray(error.details) ? error.details : [];
    const unregistered = error.status === "UNREGISTERED" ||
      details.some((item: any) => item && item.errorCode === "UNREGISTERED");
    const err = new Error(String(error.message || "Firebase message send failed"));
    (err as any).unregistered = unregistered;
    throw err;
  }
}

async function sendToAll(payload: Record<string, unknown>) {
  const admin = createClient(supabaseUrl, serviceKey);
  const [webResult, fcmResult] = await Promise.all([
    admin.from("daily_word_push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("enabled", true),
    admin.from("daily_word_fcm_tokens")
      .select("id, fcm_token")
      .eq("enabled", true),
  ]);
  if (webResult.error) throw webResult.error;
  const missingFcmTable = fcmResult.error &&
    (fcmResult.error.code === "42P01" || fcmResult.error.code === "PGRST205");
  if (fcmResult.error && !missingFcmTable) throw fcmResult.error;

  let sent = 0;
  let failed = 0;
  let webSent = 0;
  let webFailed = 0;
  let fcmSent = 0;
  let fcmFailed = 0;
  const expiredWeb: string[] = [];
  const expiredFcm: string[] = [];
  const fcmTargets: Array<{ token: string; table: "fcm" | "web"; rowId: string }> = [];
  const seenFcmTokens = new Set<string>();

  for (const device of fcmResult.data || []) {
    const tok = String(device.fcm_token || "").trim();
    if (tok && !seenFcmTokens.has(tok)) {
      seenFcmTokens.add(tok);
      fcmTargets.push({ token: tok, table: "fcm", rowId: device.id });
    }
  }

  const webSubs: any[] = [];
  for (const sub of webResult.data || []) {
    const ep = String(sub.endpoint || "");
    if (ep.startsWith("fcm:")) {
      const tok = ep.slice(4).trim();
      if (tok && !seenFcmTokens.has(tok)) {
        seenFcmTokens.add(tok);
        fcmTargets.push({ token: tok, table: "web", rowId: sub.id });
      }
    } else {
      webSubs.push(sub);
    }
  }

  await Promise.all(webSubs.map(async (sub: any) => {
    try {
      await webpush.sendNotification({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      }, JSON.stringify(payload), { TTL: 60 * 60 * 24, urgency: "high" });
      sent++;
      webSent++;
    } catch (err: any) {
      failed++;
      webFailed++;
      if (err?.statusCode === 404 || err?.statusCode === 410) expiredWeb.push(sub.id);
    }
  }));

  if (fcmTargets.length) {
    try {
      const credentials = await getFcmAccessToken();
      await Promise.all(fcmTargets.map(async (target) => {
        try {
          await sendFcmMessage(target.token, payload, credentials.token, credentials.projectId);
          sent++;
          fcmSent++;
        } catch (err: any) {
          failed++;
          fcmFailed++;
          if (err?.unregistered) {
            if (target.table === "fcm") expiredFcm.push(target.rowId);
            else expiredWeb.push(target.rowId);
          }
        }
      }));
    } catch (err) {
      failed += fcmTargets.length;
      fcmFailed += fcmTargets.length;
      console.error("[broadcast-push] Firebase delivery unavailable:", err);
    }
  }

  if (expiredWeb.length) {
    await admin.from("daily_word_push_subscriptions")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .in("id", expiredWeb);
  }
  if (expiredFcm.length) {
    await admin.from("daily_word_fcm_tokens")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .in("id", expiredFcm);
  }
  return { sent, failed, webSent, webFailed, fcmSent, fcmFailed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const admin = createClient(supabaseUrl, serviceKey);

    if (body?.action === "process_due") {
      if (!cronSecret || req.headers.get("x-push-cron-secret") !== cronSecret) {
        return json({ error: "Unauthorized scheduler request" }, 401);
      }
      const { data: due, error } = await admin
        .from("daily_word_push_broadcasts")
        .select("*")
        .eq("status", "scheduled")
        .lte("scheduled_at", new Date().toISOString())
        .order("scheduled_at", { ascending: true })
        .limit(20);
      if (error) throw error;

      const results = [];
      for (const item of due || []) {
        const { data: claimed, error: claimError } = await admin
          .from("daily_word_push_broadcasts")
          .update({ status: "sending", updated_at: new Date().toISOString() })
          .eq("id", item.id)
          .eq("status", "scheduled")
          .select("id")
          .maybeSingle();
        if (claimError || !claimed) continue;

        try {
          const payload = {
            title: item.title,
            body: item.body,
            image: item.image_url || undefined,
            displayOnly: item.click_action !== "open",
            clickAction: item.click_action === "open" ? "open" : "none",
            url: item.click_action === "open" ? (item.target_url || "/") : "",
            tag: "daily-word-broadcast-" + item.id,
          };
          const counts = await sendToAll(payload);
          await admin.from("daily_word_push_broadcasts").update({
            status: "sent", sent_at: new Date().toISOString(),
            sent_count: counts.sent, failed_count: counts.failed, error_message: null,
            updated_at: new Date().toISOString(),
          }).eq("id", item.id);
          results.push({ id: item.id, ...counts });
        } catch (err) {
          await admin.from("daily_word_push_broadcasts").update({
            status: "failed", error_message: String((err as Error)?.message || err).slice(0, 1000),
            updated_at: new Date().toISOString(),
          }).eq("id", item.id);
        }
      }
      return json({ processed: results.length, results });
    }

    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Sign in required" }, 401);
    const { data: adminRow, error: adminError } = await admin
      .from("daily_word_admins").select("active")
      .eq("user_id", userData.user.id).eq("active", true).maybeSingle();
    if (adminError || !adminRow) return json({ error: "Active admin access required" }, 403);

    if (body?.action !== "send_now") return json({ error: "Unknown action" }, 400);
    const title = String(body.title || "").trim().slice(0, 120);
    const message = String(body.body || "").trim().slice(0, 500);
    if (!title || !message) return json({ error: "Title and message are required" }, 400);

    const payload = {
      title, body: message,
      image: body.image_url || undefined,
      displayOnly: body.click_action !== "open",
      clickAction: body.click_action === "open" ? "open" : "none",
      url: body.click_action === "open" ? (String(body.target_url || "/").slice(0, 500)) : "",
      tag: "daily-word-broadcast-" + crypto.randomUUID(),
    };
    const counts = await sendToAll(payload);
    return json(counts);
  } catch (err) {
    return json({ error: String((err as Error)?.message || err) }, 500);
  }
});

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

webpush.setVapidDetails(subject, publicKey, privateKey);

async function sendToAll(payload: Record<string, unknown>) {
  const admin = createClient(supabaseUrl, serviceKey);
  const { data: subscriptions, error } = await admin
    .from("daily_word_push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("enabled", true);
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  const expired: string[] = [];

  await Promise.all((subscriptions || []).map(async (sub: any) => {
    try {
      await webpush.sendNotification({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      }, JSON.stringify(payload), { TTL: 60 * 60 * 24, urgency: 'high' });
      sent++;
    } catch (err: any) {
      failed++;
      if (err?.statusCode === 404 || err?.statusCode === 410) expired.push(sub.id);
    }
  }));

  if (expired.length) {
    await admin.from("daily_word_push_subscriptions")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .in("id", expired);
  }
  return { sent, failed };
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
            status: "failed", error_message: String(err?.message || err).slice(0, 1000),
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

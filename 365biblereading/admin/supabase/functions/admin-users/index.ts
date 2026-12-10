import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return reply({ error: "Sign in required." }, 401);

    const caller = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: authError } = await caller.auth.getUser();
    if (authError || !user) return reply({ error: "Invalid session." }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: role, error: roleError } = await admin
      .from("daily_word_admins")
      .select("role,active")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError || !role?.active) return reply({ error: "Not authorised." }, 403);

    const { action, user_id, email } = await req.json();

    if (action === "list_users") {
      if (role.role !== "super_admin") return reply({ error: "Only the Super Admin can list Auth account details." }, 403);
      const users: unknown[] = [];
      let page = 1;
      while (page <= 100) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
        if (error) throw error;
        users.push(...data.users);
        if (data.users.length < 100) break;
        page++;
      }
      return reply({ users });
    }

    if (action === "update_email") {
      if (!user_id || typeof email !== "string" || !email.includes("@")) return reply({ error: "A valid user and email are required." }, 400);
      const { error } = await admin.auth.admin.updateUserById(user_id, { email, email_confirm: false });
      if (error) throw error;
      return reply({ success: true, message: "Email update submitted. Confirmation may be required." });
    }

    if (action === "reset_password") {
      if (!user_id) return reply({ error: "User ID is required." }, 400);
      const { data: target, error: findError } = await admin.auth.admin.getUserById(user_id);
      if (findError) throw findError;
      if (!target.user?.email) return reply({ error: "This member has no email address." }, 400);
      const { error } = await admin.auth.resetPasswordForEmail(target.user.email, {
        redirectTo: Deno.env.get("PASSWORD_RESET_REDIRECT") || undefined,
      });
      if (error) throw error;
      return reply({ success: true });
    }

    if (action === "delete_user") {
      if (!user_id || user_id === user.id) return reply({ error: "You cannot delete your own signed-in administrator account here." }, 400);
      if (role.role !== "super_admin") return reply({ error: "Only the Super Admin can delete member accounts." }, 403);
      const { data: targetRole } = await admin.from("daily_word_admins").select("role").eq("user_id", user_id).maybeSingle();
      if (targetRole) return reply({ error: "Administrator accounts cannot be deleted from member management." }, 403);
      const { error } = await admin.auth.admin.deleteUser(user_id);
      if (error) throw error;
      return reply({ success: true });
    }

    return reply({ error: "Unknown action." }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
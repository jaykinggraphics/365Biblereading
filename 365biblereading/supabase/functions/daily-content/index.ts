import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const openAiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openAiKey) return reply({ error: "AI fallback is not configured. Add the OPENAI_API_KEY secret in Supabase." }, 503);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Sign in is required." }, 401);
    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);

    const { action, studyDate, chapterReference, verses } = await req.json();
    if (!/^2027-\d{2}-\d{2}$/.test(studyDate || "") || !/^\d{4}-\d{2}-\d{2}$/.test(studyDate || "")) {
      return reply({ error: "A valid 2027 study date is required." }, 400);
    }
    if (!chapterReference || !Array.isArray(verses) || verses.length < 3) {
      return reply({ error: "The assigned chapter text is required to create passage-specific content." }, 400);
    }
    const passage = verses.slice(0, 120).map((v: any) => ({
      verse: Number(v.number), text: String(v.text || "").slice(0, 900)
    })).filter((v: any) => v.verse > 0 && v.text);
    if (passage.length < 3) return reply({ error: "The Bible passage did not contain enough readable verses." }, 400);

    const db = createClient(url, serviceKey);
    const table = action === "generate_quiz" ? "daily_quizzes" : "daily_studies";
    const { data: existing, error: readError } = await db.from(table).select("*").eq(action === "generate_quiz" ? "quiz_date" : "study_date", studyDate).maybeSingle();
    if (readError) throw readError;
    if (existing?.published) return reply({ success: true, existing: true, content: existing });
    if (existing && !existing.published) return reply({ error: "An administrator has saved a draft for this date. Please check back after it is published." }, 409);

    const schema = action === "generate_quiz"
      ? { type: "object", additionalProperties: false, properties: { questions: { type: "array", minItems: 20, maxItems: 20, items: { type: "object", additionalProperties: false, properties: { question: { type: "string" }, options: { type: "array", minItems: 4, maxItems: 4, items: { type: "string" } }, correct: { type: "integer", minimum: 0, maximum: 3 }, reference: { type: "string" }, explanation: { type: "string" } }, required: ["question","options","correct","reference","explanation"] } } }, required: ["questions"] }
      : { type: "object", additionalProperties: false, properties: { introduction: { type: "string" }, background: { type: "string" }, key_verse_reference: { type: "string" }, key_verse_text: { type: "string" }, key_verse_version: { type: "string" }, study_reflection: { type: "string" }, reflection_questions: { type: "array", minItems: 6, maxItems: 6, items: { type: "string" } }, application: { type: "string" }, prayer_point: { type: "string" } }, required: ["introduction","background","key_verse_reference","key_verse_text","key_verse_version","study_reflection","reflection_questions","application","prayer_point"] };

    const task = action === "generate_quiz"
      ? "Create exactly 20 distinct, challenging but fair four-option multiple-choice questions. Every question must be answerable from the supplied chapter only. Avoid generic theology questions and avoid copying verse text as options. Each option must be plausible; exactly one correct index (0-3). Explain the correct answer briefly and cite a verse in this chapter."
      : "Write a substantive, chapter-specific Bible study for this passage: introduction, historical/literary background, careful exposition, exactly six reflection questions, practical application and a prayer point. Choose the most meaningful key verse from the supplied passage and quote it exactly as supplied. Do not invent historical claims or add facts not supported by the text. Be theologically careful and non-generic.";

    const ai = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.35,
        response_format: { type: "json_schema", json_schema: { name: action === "generate_quiz" ? "chapter_quiz" : "chapter_study", strict: true, schema } },
        messages: [
          { role: "system", content: "You are a careful Bible-study editor. Ground every statement and question in the supplied Scripture. Never fabricate verses, references, events, or quotations." },
          { role: "user", content: `Date: ${studyDate}\nPassage: ${chapterReference}\nTranslation: KJV\nTask: ${task}\nSCRIPTURE VERSES:\n${passage.map((v: any) => v.verse + ". " + v.text).join("\n")}` }
        ]
      })
    });
    const aiData = await ai.json();
    if (!ai.ok) throw new Error(aiData?.error?.message || "The AI content service could not prepare this lesson.");
    const raw = aiData.choices?.[0]?.message?.content;
    if (!raw) throw new Error("The AI returned an empty response.");
    const generated = JSON.parse(raw);

    if (action === "generate_quiz") {
      if (generated.questions?.length !== 20 || generated.questions.some((q: any) => !q.question || q.options?.length !== 4 || q.correct < 0 || q.correct > 3)) throw new Error("The generated quiz did not pass validation.");
      const row = { quiz_date: studyDate, chapter_reference: chapterReference, questions: generated.questions, published: true, auto_generated: true, updated_by: null, updated_at: new Date().toISOString() };
      const { data, error } = await db.from("daily_quizzes").insert(row).select("*").single();
      if (error) throw error;
      return reply({ success: true, generated: true, content: data });
    }

    const row = { study_date: studyDate, chapter_reference: chapterReference, ...generated, published: true, auto_generated: true, updated_by: null, updated_at: new Date().toISOString() };
    const { data, error } = await db.from("daily_studies").insert(row).select("*").single();
    if (error) throw error;
    return reply({ success: true, generated: true, content: data });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Unable to generate the daily content." }, 500);
  }
});

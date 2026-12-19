// Supabase Edge Function: submit-roadmap
// Ports roadmaps/services/submissions.py + honeypot + rate limiting (5/hour/IP).
// Deploy with: supabase functions deploy submit-roadmap --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_CHECKPOINTS = 30;
const MAX_RESOURCES_PER_CHECKPOINT = 8;
const SUBMISSIONS_PER_HOUR = 5;

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "*").split(",").map((s) => s.trim());

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  let allowOrigin = "*";
  if (!ALLOWED_ORIGINS.includes("*")) {
    allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || "";
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(body: unknown, status: number, req: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return (u.protocol === "http:" || u.protocol === "https:") && Boolean(u.hostname);
  } catch {
    return false;
  }
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function clientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

interface ParsedResource {
  title: string;
  description: string;
  url: string;
}

interface ParsedCheckpoint {
  title: string;
  description: string;
  resources: ParsedResource[];
}

function parseSubmission(raw: Record<string, unknown>) {
  const errors: Record<string, string> = {};

  function text(obj: Record<string, unknown>, key: string, errKey: string, label: string, maxLen: number, required = false): string {
    const val = typeof obj[key] === "string" ? obj[key].trim() : "";
    if (required && !val) errors[errKey] = `${label} is required.`;
    else if (val.length > maxLen) errors[errKey] = `${label} must be at most ${maxLen} characters.`;
    return val;
  }

  const title = text(raw, "title", "title", "Title", 200, true);
  const description = text(raw, "description", "description", "Description", 2000, true);
  const submitter_name = text(raw, "submitter_name", "submitter_name", "Name", 100);
  const submitter_email = text(raw, "submitter_email", "submitter_email", "Email", 254);

  if (submitter_email && !errors["submitter_email"] && !isValidEmail(submitter_email)) {
    errors["submitter_email"] = "Enter a valid email address.";
  }

  const rawCheckpoints = Array.isArray(raw["checkpoints"]) ? raw["checkpoints"] : [];
  if (rawCheckpoints.length === 0) {
    errors["__all__"] = "Add at least one checkpoint.";
  } else if (rawCheckpoints.length > MAX_CHECKPOINTS) {
    errors["__all__"] = `A roadmap can have at most ${MAX_CHECKPOINTS} checkpoints.`;
  }

  const checkpoints: ParsedCheckpoint[] = [];
  for (let ci = 0; ci < Math.min(rawCheckpoints.length, MAX_CHECKPOINTS); ci++) {
    const cpObj = (rawCheckpoints[ci] && typeof rawCheckpoints[ci] === "object"
      ? rawCheckpoints[ci]
      : {}) as Record<string, unknown>;
    const prefix = `cp-${ci}`;
    const cpTitle = text(cpObj, "title", `${prefix}-title`, "Checkpoint title", 150, true);
    const cpDesc = text(cpObj, "description", `${prefix}-description`, "Checkpoint description", 1000);

    const rawResources = Array.isArray(cpObj["resources"]) ? cpObj["resources"] : [];
    if (rawResources.length === 0) {
      errors[prefix] = "Every checkpoint needs at least one resource.";
    } else if (rawResources.length > MAX_RESOURCES_PER_CHECKPOINT) {
      errors[prefix] = `At most ${MAX_RESOURCES_PER_CHECKPOINT} resources per checkpoint.`;
    }

    const resources: ParsedResource[] = [];
    for (let ri = 0; ri < Math.min(rawResources.length, MAX_RESOURCES_PER_CHECKPOINT); ri++) {
      const rObj = (rawResources[ri] && typeof rawResources[ri] === "object"
        ? rawResources[ri]
        : {}) as Record<string, unknown>;
      const rp = `${prefix}-r-${ri}`;
      const rTitle = text(rObj, "title", `${rp}-title`, "Resource title", 150, true);
      const rDesc = text(rObj, "description", `${rp}-description`, "Description", 1000);
      const rUrl = text(rObj, "url", `${rp}-url`, "URL", 500, true);
      if (rUrl && !errors[`${rp}-url`] && !isValidHttpUrl(rUrl)) {
        errors[`${rp}-url`] = "Enter a valid link starting with http:// or https://";
      }
      resources.push({ title: rTitle, description: rDesc, url: rUrl });
    }

    checkpoints.push({ title: cpTitle, description: cpDesc, resources });
  }

  return {
    data: { title, description, submitter_name, submitter_email, checkpoints },
    errors,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json({ ok: false, errors: { __all__: "Method not allowed." } }, 405, req);
  }

  const thanks = { ok: true, redirect: "/contribute/thanks/" };

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ ok: false, errors: { __all__: "Invalid submission payload." } }, 400, req);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, errors: { __all__: "Invalid JSON body." } }, 400, req);
  }

  // Honeypot: real people never see this field, bots fill it in.
  if (typeof body["website"] === "string" && body["website"].trim() !== "") {
    return json(thanks, 200, req);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const salt = Deno.env.get("RATE_LIMIT_SALT") || serviceKey.slice(0, 16);
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const ipHash = await sha256Hex(`${salt}:${clientIp(req)}`);
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();

  // Best-effort cleanup of old rate-limit records.
  await supabase.from("submission_attempts").delete().lt("created_at", oneHourAgo);

  const { count, error: countErr } = await supabase
    .from("submission_attempts")
    .select("*", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", oneHourAgo);

  if (countErr) {
    console.error("Rate limit check error:", countErr);
    return json({ ok: false, errors: { __all__: "Something went wrong. Please try again." } }, 500, req);
  }
  if ((count ?? 0) >= SUBMISSIONS_PER_HOUR) {
    return json(
      { ok: false, errors: { __all__: "Too many submissions from this address. Try again later." } },
      429,
      req,
    );
  }

  const { data, errors } = parseSubmission(body);
  if (Object.keys(errors).length > 0) {
    return json({ ok: false, errors }, 400, req);
  }

  const { error: saveErr } = await supabase.rpc("submit_roadmap", { p_payload: data });
  if (saveErr) {
    console.error("submit_roadmap error:", saveErr);
    return json({ ok: false, errors: { __all__: "Could not save your submission. Please try again." } }, 500, req);
  }

  await supabase.from("submission_attempts").insert({ ip_hash: ipHash });
  return json(thanks, 200, req);
});

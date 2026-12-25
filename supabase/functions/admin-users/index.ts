import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const PUBLISHABLE_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
const SITE_ORIGIN = "https://xtatura.vercel.app";
const headersFor = () => ({
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string) => new Response(JSON.stringify(body), {
  status,
  headers: { ...headersFor(origin), "Content-Type": "application/json" },
});

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") ?? "";
  if (request.method === "OPTIONS") return new Response("ok", { headers: headersFor(origin) });
  if (request.method !== "POST") return json({ error: "Método não permitido." }, 405, origin);
  if (origin && origin !== SITE_ORIGIN) return json({ error: "Origem não autorizada." }, 403, origin);
  if (!SERVICE_KEY || !SUPABASE_URL || !PUBLISHABLE_KEY) return json({ error: "Configuração administrativa indisponível." }, 500, origin);

  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Sessão em falta." }, 401, origin);

  const authClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: userError } = await authClient.auth.getUser(token);
  if (userError || !user) return json({ error: "Sessão inválida ou expirada." }, 401, origin);

  const service = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: actor, error: actorError } = await service
    .from("admin_users").select("role").eq("user_id", user.id).maybeSingle();
  if (actorError || actor?.role !== "super_admin") return json({ error: "Só o Super Admin pode gerir administradores." }, 403, origin);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: "Pedido inválido." }, 400, origin); }

  if (body.action === "invite") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Email inválido." }, 400, origin);
    if (email === "xtatura@gmail.com") return json({ error: "O Super Admin não pode ser convidado como administrador normal." }, 400, origin);

    const { data: invitation, error: inviteError } = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${SITE_ORIGIN}/admin`,
      data: { invited_by: user.email ?? "Super Admin" },
    });
    if (inviteError || !invitation.user) return json({ error: inviteError?.message ?? "Não foi possível enviar o convite." }, 400, origin);
    const { error: insertError } = await service.from("admin_users").upsert({
      user_id: invitation.user.id,
      email,
      role: "admin",
      created_by: user.id,
    }, { onConflict: "user_id" });
    if (insertError) return json({ error: insertError.message }, 500, origin);
    return json({ ok: true, email }, 200, origin);
  }

  if (body.action === "remove") {
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(userId) || userId === user.id) return json({ error: "Administrador inválido." }, 400, origin);
    const { data: target, error: targetError } = await service
      .from("admin_users").select("role").eq("user_id", userId).maybeSingle();
    if (targetError || !target || target.role !== "admin") return json({ error: "Só é possível remover contas de administrador normal." }, 400, origin);
    const { error: deleteError } = await service.from("admin_users").delete().eq("user_id", userId);
    if (deleteError) return json({ error: deleteError.message }, 500, origin);
    return json({ ok: true }, 200, origin);
  }

  return json({ error: "Acção desconhecida." }, 400, origin);
});

// Edge Function "firma": entrega la URL temporal (60 s) de la firma de una visita y registra el acceso.
// Solo puede usarla un usuario del panel que pueda ver esa visita (la verificación la hace la base con RLS,
// usando el token del propio usuario). Si no se puede registrar el acceso, NO se entrega la URL.
// Desplegar con:  supabase functions deploy firma --no-verify-jwt
// Usa el mismo secreto ALLOWED_ORIGIN que "registrar".
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const ALLOWED = (Deno.env.get("ALLOWED_ORIGIN") ?? "")
  .split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
const originAllowed = (o: string | null) => ALLOWED.includes("*") || (!!o && ALLOWED.includes(o));
const corsFor = (req: Request): Record<string, string> => {
  const o = req.headers.get("origin");
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (originAllowed(o)) h["Access-Control-Allow-Origin"] = ALLOWED.includes("*") ? "*" : o!;
  return h;
};

Deno.serve(async (req) => {
  const cors = corsFor(req);
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const origin = req.headers.get("origin");
  if (origin && !originAllowed(origin)) return json({ error: "Origen no permitido" }, 403);

  const token = req.headers.get("authorization") ?? "";
  if (!token.startsWith("Bearer ")) return json({ error: "No autorizado" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Solicitud inválida" }, 400); }
  const visitaId = typeof body.visita_id === "string" ? body.visita_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(visitaId)) return json({ error: "Solicitud inválida" }, 400);

  const url = Deno.env.get("SUPABASE_URL")!;
  // 1) Quién pide: el token del propio usuario.
  const userSb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: token } }, auth: { persistSession: false } });
  const { data: { user }, error: errUser } = await userSb.auth.getUser();
  if (errUser || !user?.email) return json({ error: "No autorizado" }, 401);

  // 2) Qué puede ver: la consulta corre con RLS del usuario; si no puede ver la visita, no devuelve nada.
  const { data: visita, error: errVis } = await userSb.from("visitas").select("id, firma_path").eq("id", visitaId).maybeSingle();
  if (errVis) return json({ error: "Servicio no disponible, intente de nuevo" }, 503);
  if (!visita?.firma_path) return json({ error: "No encontrada o sin acceso" }, 404);

  // 3) Registrar el acceso ANTES de entregar la URL. Si falla, no se entrega.
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error: errAud } = await sb.from("auditoria_firmas").insert({ usuario: user.email, visita_id: visitaId });
  if (errAud) { console.error("auditoria_firmas:", errAud.code); return json({ error: "No se pudo registrar el acceso. Firma no abierta." }, 500); }

  // 4) URL temporal de 60 segundos.
  const { data: signed, error: errSign } = await sb.storage.from("firmas").createSignedUrl(visita.firma_path, 60);
  if (errSign || !signed?.signedUrl) return json({ error: "No se pudo generar la firma" }, 500);
  return json({ url: signed.signedUrl });
});

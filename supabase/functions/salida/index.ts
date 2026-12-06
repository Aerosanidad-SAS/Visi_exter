// Edge Function pública "salida": la persona escanea el QR de salida de su sede, escribe su documento
// y el SERVIDOR registra la hora de salida (now()). El navegador no puede elegir la hora ni la sede.
// Desplegar con:  supabase functions deploy salida --no-verify-jwt
// Usa el mismo secreto ALLOWED_ORIGIN que "registrar".
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const ALLOWED = (Deno.env.get("ALLOWED_ORIGIN") ?? "")
  .split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
const originAllowed = (o: string | null) => ALLOWED.includes("*") || (!!o && ALLOWED.includes(o));
const corsFor = (req: Request): Record<string, string> => {
  const o = req.headers.get("origin");
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (originAllowed(o)) h["Access-Control-Allow-Origin"] = ALLOWED.includes("*") ? "*" : o!;
  return h;
};

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  const cors = corsFor(req);
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const origin = req.headers.get("origin");
  if (origin && !originAllowed(origin)) return json({ error: "Origen no permitido" }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Solicitud inválida" }, 400); }

  const sedeCodigo = s(b.sede, 40);
  const documento = s(b.documento, 20);
  if (!/^[A-Za-z0-9]{5,20}$/.test(documento) || !sedeCodigo) return json({ error: "Documento inválido" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: sede, error: errSede } = await sb.from("sedes").select("codigo").eq("codigo", sedeCodigo).maybeSingle();
  if (errSede) return json({ error: "Servicio no disponible, intente de nuevo en unos minutos" }, 503);
  if (!sede) return json({ error: "Sede no válida. Escanee el código QR de su sede." }, 400);

  // Ingreso abierto de esa sede, de las últimas 36 h, sin salida todavía.
  const desde = new Date(Date.now() - 36 * 3_600_000).toISOString();
  const { data: abiertas, error: errBuscar } = await sb.from("visitas")
    .select("id, nombres")
    .eq("sede", sedeCodigo).eq("documento", documento).is("hora_salida", null).gte("creado_en", desde)
    .order("creado_en", { ascending: false }).limit(1);
  if (errBuscar) return json({ error: "Servicio no disponible, intente de nuevo en unos minutos" }, 503);
  if (!abiertas || abiertas.length === 0) {
    return json({ error: "No encontramos un ingreso abierto con ese documento en esta sede." }, 404);
  }

  // La hora la fija el servidor: el trigger de la base reemplaza hora_salida por now().
  const { error: errUpd } = await sb.from("visitas")
    .update({ hora_salida: new Date().toISOString(), salida_registrada_por: `QR ${sedeCodigo}` })
    .eq("id", abiertas[0].id);
  if (errUpd) return json({ error: "No se pudo registrar la salida, intente de nuevo" }, 500);

  return json({ ok: true });
});

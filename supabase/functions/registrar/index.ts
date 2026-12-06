// Edge Function pública "registrar": valida, anti-abuso, guarda firma privada y registro con hash.
// Desplegar con:  supabase functions deploy registrar --no-verify-jwt
// Secretos opcionales: TURNSTILE_SECRET, TEAMS_WEBHOOK_URL, ALLOWED_ORIGIN
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "*";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sha256 = async (txt: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Solicitud inválida" }, 400); }

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const ua = s(req.headers.get("user-agent"), 300);

  const d = {
    tipo_documento: s(b.tipo_documento, 5), documento: s(b.documento, 20), nombres: s(b.nombres, 120),
    empresa: s(b.empresa, 120), area: s(b.area, 80), persona_visitada: s(b.persona_visitada, 120),
    motivo: s(b.motivo, 80), eps: s(b.eps, 60), arl: s(b.arl, 60), observaciones: s(b.observaciones, 300),
    aviso_version: s(b.aviso_version, 40), formato_codigo: s(b.formato_codigo, 40), formato_version: s(b.formato_version, 20),
  };
  if (!["CC", "CE", "PA", "PPT", "TI"].includes(d.tipo_documento) || !/^[A-Za-z0-9]{5,20}$/.test(d.documento) ||
      d.nombres.length < 3 || !d.area || !d.persona_visitada || !d.motivo || !d.aviso_version) {
    return json({ error: "Datos incompletos o inválidos" }, 400);
  }
  if (b.acepta_datos !== true || b.acepta_firma !== true) return json({ error: "Falta la autorización de datos o de firma" }, 400);

  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.firma_png ?? ""));
  if (!m || m[1].length > 400_000) return json({ error: "Firma inválida" }, 400);
  const png = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
  if (png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) return json({ error: "Firma inválida" }, 400);

  // Captcha (si está configurado)
  const tsSecret = Deno.env.get("TURNSTILE_SECRET");
  if (tsSecret) {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: tsSecret, response: s(b.turnstile, 2048), remoteip: ip }),
    });
    if (!(await r.json()).success) return json({ error: "Verificación fallida, intente de nuevo" }, 400);
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // Límite de peticiones: máx. 30 por IP cada 10 minutos (alto a propósito: los visitantes
  // que usan el wifi de la empresa comparten una misma IP pública)
  if (ip) {
    const desde = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await sb.from("intentos").select("*", { count: "exact", head: true }).eq("ip", ip).gte("creado_en", desde);
    if ((count ?? 0) >= 30) return json({ error: "Demasiados intentos. Espere unos minutos." }, 429);
    await sb.from("intentos").insert({ ip });
  }

  const id = crypto.randomUUID();
  const now = new Date();
  const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}.png`;
  const hash = await sha256(JSON.stringify({ id, ...d, ts: now.toISOString() }) + (await sha256(m[1])));

  const up = await sb.storage.from("firmas").upload(path, png, { contentType: "image/png", upsert: false });
  if (up.error) { console.error(up.error); return json({ error: "No se pudo guardar la firma" }, 500); }

  const ins = await sb.from("visitas").insert({
    id, ...d, empresa: d.empresa || null, eps: d.eps || null, arl: d.arl || null, observaciones: d.observaciones || null,
    firma_path: path, acepta_datos: true, acepta_firma: true, hash_registro: hash, ip: ip || null, user_agent: ua,
  });
  if (ins.error) {
    console.error(ins.error); await sb.storage.from("firmas").remove([path]);
    return json({ error: "No se pudo guardar el registro" }, 500);
  }

  // Aviso opcional a Teams (webhook de Workflows). No se envían documento ni firma.
  const hook = Deno.env.get("TEAMS_WEBHOOK_URL");
  if (hook) {
    fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `Visita: ${d.nombres} (${d.empresa || "sin empresa"}) para ${d.persona_visitada}, área ${d.area}.` }) }).catch(() => {});
  }
  return json({ id });
});

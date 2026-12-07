// Edge Function pública "registrar": valida, anti-abuso, guarda firma privada y registro con hash.
// Desplegar con:  supabase functions deploy registrar --no-verify-jwt
// Secretos opcionales: TURNSTILE_SECRET, TEAMS_WEBHOOK_URL
// Secreto recomendado: ALLOWED_ORIGIN (uno o varios orígenes separados por coma, sin barra final).
//   Ej.: supabase secrets set ALLOWED_ORIGIN="https://usuario.github.io,https://visitas.miempresa.com"
//   Si no está definido, el CORS queda CERRADO (ningún navegador podrá usar la función).
//   Solo si realmente se quiere abrir a cualquier origen: ALLOWED_ORIGIN="*".
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// Orígenes permitidos (cerrado por defecto: sin ALLOWED_ORIGIN no se permite ningún origen)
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
  // Solo se emite Allow-Origin si el origen está permitido; si no, el navegador bloquea la respuesta.
  if (originAllowed(o)) h["Access-Control-Allow-Origin"] = ALLOWED.includes("*") ? "*" : o!;
  return h;
};

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sha256 = async (txt: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  const cors = corsFor(req);
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  // Un navegador siempre envía Origin: si viene y no está permitido, se rechaza también en el servidor.
  // (Las llamadas sin Origin no son de navegador; las frenan el captcha y el límite por IP.)
  const origin = req.headers.get("origin");
  if (origin && !originAllowed(origin)) return json({ error: "Origen no permitido" }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Solicitud inválida" }, 400); }

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const ua = s(req.headers.get("user-agent"), 300);

  const d = {
    tipo_documento: s(b.tipo_documento, 5), documento: s(b.documento, 20), nombres: s(b.nombres, 120),
    empresa: s(b.empresa, 120), area: s(b.area, 80), persona_visitada: s(b.persona_visitada, 120),
    motivo: s(b.motivo, 80), eps: s(b.eps, 60), arl: s(b.arl, 60), observaciones: s(b.observaciones, 300),
    aviso_version: s(b.aviso_version, 40), formato_codigo: s(b.formato_codigo, 40), formato_version: s(b.formato_version, 20),
    sede: s(b.sede, 40),
  };
  if (["CC", "CE", "PA", "PPT", "TI"].indexOf(d.tipo_documento) < 0 || !/^[A-Za-z0-9]{5,20}$/.test(d.documento) ||
      d.nombres.length < 3 || !d.area || !d.persona_visitada || !d.motivo || !d.aviso_version || !d.eps || !d.arl) {
    return json({ error: "Datos incompletos o inválidos" }, 400);
  }
  if (b.acepta_datos !== true || b.acepta_firma !== true) return json({ error: "Falta la autorización de datos o de firma" }, 400);

  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.firma_png ?? ""));
  if (!m || m[1].length > 400_000) return json({ error: "Firma inválida" }, 400);
  let png: Uint8Array;
  try { png = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)); } catch { return json({ error: "Firma inválida" }, 400); }
  if (png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) return json({ error: "Firma inválida" }, 400);

  // Captcha (si está configurado)
  const tsSecret = Deno.env.get("TURNSTILE_SECRET");
  if (tsSecret) {
    let ok = false;
    try {
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: new URLSearchParams({ secret: tsSecret, response: s(b.turnstile, 2048), remoteip: ip }),
        signal: AbortSignal.timeout(5000),
      });
      const j = await r.json(); // lanza si no es JSON
      ok = r.ok && j?.success === true;
    } catch (e) {
      // Falla cerrada: si no se puede verificar el captcha, no se deja pasar el registro.
      console.error("turnstile siteverify falló:", e instanceof Error ? e.name : "error");
      return json({ error: "No se pudo verificar la solicitud, intente de nuevo" }, 503);
    }
    if (!ok) return json({ error: "Verificación fallida, intente de nuevo" }, 400);
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // La sede la decide el QR escaneado (no el visitante). Se valida contra la tabla "sedes" en el servidor.
  {
    const { data: sedeOk, error: errSede } = await sb.from("sedes").select("codigo").eq("codigo", d.sede).maybeSingle();
    if (errSede) return json({ error: "Servicio no disponible, intente de nuevo en unos minutos" }, 503);
    if (!sedeOk) return json({ error: "Sede no válida. Escanee el código QR de su sede." }, 400);
  }

  // Límite de peticiones: máx. 30 por IP cada 10 minutos (alto a propósito: los visitantes
  // que usan el wifi de la empresa comparten una misma IP pública).
  // Sin IP no se deja pasar sin límite: se usa como clave de respaldo el hash del user-agent
  // (todos los clientes sin IP y con el mismo UA comparten cupo). Esta clave solo se usa
  // en "intentos"; en "visitas" la IP sigue guardándose como null si no existe.
  const claveLimite = ip || `ua:${(await sha256(ua)).slice(0, 32)}`;
  {
    const desde = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count, error: errCount } = await sb.from("intentos").select("*", { count: "exact", head: true }).eq("ip", claveLimite).gte("creado_en", desde);
    if (errCount) {
      // Falla cerrada: si no se puede comprobar el límite, se rechaza (sin detalles al cliente).
      console.error("intentos: error al contar", { code: errCount.code, message: errCount.message });
      return json({ error: "Servicio no disponible, intente de nuevo en unos minutos" }, 503);
    }
    if ((count ?? 0) >= 30) return json({ error: "Demasiados intentos. Espere unos minutos." }, 429);
    const { error: errIns } = await sb.from("intentos").insert({ ip: claveLimite });
    // No se bloquea el registro por esto, pero queda registrado (sin datos personales) para poder corregirlo.
    if (errIns) console.error("intentos: error al registrar intento", { code: errIns.code, message: errIns.message });
  }

  const id = crypto.randomUUID();
  const now = new Date();
  const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}.png`;
  const hash = await sha256(JSON.stringify({ id, ...d, ts: now.toISOString() }) + (await sha256(m[1])));

  const up = await sb.storage.from("firmas").upload(path, png, { contentType: "image/png", upsert: false });
  if (up.error) { console.error("storage firmas:", up.error.name); return json({ error: "No se pudo guardar la firma" }, 500); }

  const ins = await sb.from("visitas").insert({
    id, ...d, empresa: d.empresa || null, eps: d.eps || null, arl: d.arl || null, observaciones: d.observaciones || null,
    firma_path: path, acepta_datos: true, acepta_firma: true, hash_registro: hash, ip: ip || null, user_agent: ua,
  });
  if (ins.error) {
    console.error("visitas insert:", ins.error.code); await sb.storage.from("firmas").remove([path]);
    return json({ error: "No se pudo guardar el registro" }, 500);
  }

  // Aviso opcional a Teams (webhook de Workflows). No se envían datos del visitante
  // (ni nombre, ni documento, ni empresa, ni firma): solo fecha/hora, área y persona visitada.
  // Un fallo del aviso nunca rompe el registro, que ya quedó guardado.
  const hook = Deno.env.get("TEAMS_WEBHOOK_URL");
  if (hook) {
    try {
      const cuando = now.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" });
      const r = await fetch(hook, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `Nueva visita registrada (${cuando}) para ${d.persona_visitada}, área ${d.area}.` }),
        signal: AbortSignal.timeout(4000),
      });
      // No se registra la URL del webhook (es un secreto), solo el estado.
      if (!r.ok) console.error("teams webhook respondió con estado", r.status);
    } catch (e) {
      console.error("teams webhook falló:", e instanceof Error ? e.name : "error");
    }
  }
  return json({ id });
});

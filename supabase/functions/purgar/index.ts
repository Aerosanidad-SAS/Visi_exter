// Borrado por retención. Solo corre si se invoca con la clave PURGA_KEY (no hay ejecución automática).
//
// Dos limpiezas independientes:
//  A) INTENTOS (IP de anti-abuso): se borran los de más de INTENTOS_RETENCION_HORAS. NO depende del plazo legal.
//  B) VISITAS (documento, nombres, IP, user_agent, firma): APAGADO hasta que Jurídico defina el plazo y
//     Sistemas configure el secreto RETENCION_DIAS. Sin él NO se borra ninguna visita (responde 400).
//
//   supabase secrets set RETENCION_DIAS=<plazo-definido-por-Juridico> PURGA_KEY=<clave-larga-aleatoria>
//   supabase functions deploy purgar --no-verify-jwt
// Se invoca (p. ej. 1 vez al día) con:  POST .../functions/v1/purgar   header  x-purga-key: <PURGA_KEY>
// Agregar ?simular=1 para ver cuántos registros se borrarían sin borrar nada (intentos y visitas).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// DECISIÓN TÉCNICA PENDIENTE DE CONFIRMAR (no es un plazo legal): los intentos solo sirven para el límite
// anti-abuso de "registrar" (ventana de 10 min), así que 24 h de conservación es holgado y conservador.
// Confirmar este valor con Sistemas/Jurídico; no depende de RETENCION_DIAS.
const INTENTOS_RETENCION_HORAS = 24;
const LOTE_VISITAS = 500;

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const key = Deno.env.get("PURGA_KEY");
  if (!key || key.length < 16 || req.headers.get("x-purga-key") !== key) return json({ error: "No autorizado" }, 401);
  const simular = new URL(req.url).searchParams.get("simular") === "1";

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // A) Intentos (IP anti-abuso): se limpian siempre, con o sin RETENCION_DIAS.
  const corteIntentos = new Date(Date.now() - INTENTOS_RETENCION_HORAS * 3_600_000).toISOString();
  const intentos: { corte: string; borrados?: number; a_borrar?: number; error?: string } = { corte: corteIntentos };
  if (simular) {
    const { count, error } = await sb.from("intentos").select("*", { count: "exact", head: true }).lt("creado_en", corteIntentos);
    if (error) { console.error("intentos (simulación):", error); intentos.error = "Error consultando intentos"; }
    else intentos.a_borrar = count ?? 0;
  } else {
    const { count, error } = await sb.from("intentos").delete({ count: "exact" }).lt("creado_en", corteIntentos);
    if (error) { console.error("intentos (borrado):", error); intentos.error = "No se pudieron borrar los intentos"; }
    else intentos.borrados = count ?? 0;
  }

  // B) Visitas (datos personales): el plazo lo define Jurídico; sin él no se borra nada.
  const dias = Number(Deno.env.get("RETENCION_DIAS"));
  if (!Number.isInteger(dias) || dias < 30) {
    // Se responde 400 a propósito (aunque los intentos ya se hayan limpiado) para que quede visible que falta el plazo.
    return json({ error: "Retención no definida (RETENCION_DIAS >= 30)", simulacion: simular, intentos, visitas: { omitido: true } }, 400);
  }

  const corte = new Date(Date.now() - dias * 86_400_000).toISOString();
  const fallo = (msg: string) => { console.error(msg); return json({ error: msg, simulacion: simular, intentos, visitas: { corte } }, 500); };

  const { data, error } = await sb.from("visitas").select("id,firma_path").lt("creado_en", corte).limit(LOTE_VISITAS);
  if (error) { console.error(error); return fallo("Error consultando visitas"); }
  if (simular || !data.length) {
    return json({ simulacion: simular, intentos, visitas: { corte, a_borrar: data.length } }, intentos.error ? 500 : 200);
  }

  // 1) archivos de firma; 2) solo si se borraron, las filas (así no quedan firmas huérfanas)
  const rm = await sb.storage.from("firmas").remove(data.map((r: { firma_path: string }) => r.firma_path));
  if (rm.error) { console.error(rm.error); return fallo("No se pudieron borrar las firmas"); }
  const del = await sb.from("visitas").delete().in("id", data.map((r: { id: string }) => r.id));
  if (del.error) { console.error(del.error); return fallo("No se pudieron borrar los registros"); }

  return json(
    { simulacion: false, intentos, visitas: { corte, borrados: data.length, quedan_posiblemente_mas: data.length === LOTE_VISITAS } },
    intentos.error ? 500 : 200,
  );
});

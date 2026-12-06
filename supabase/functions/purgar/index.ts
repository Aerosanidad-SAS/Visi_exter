// Borrado por retención. APAGADO por defecto: no hace nada hasta que Jurídico defina el plazo
// y Sistemas configure el secreto RETENCION_DIAS.
//   supabase secrets set RETENCION_DIAS=365 PURGA_KEY=<clave-larga-aleatoria>
//   supabase functions deploy purgar --no-verify-jwt
// Se invoca (p. ej. 1 vez al día) con:  POST .../functions/v1/purgar   header  x-purga-key: <PURGA_KEY>
// Agregar ?simular=1 para ver cuántos registros se borrarían sin borrar nada.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const key = Deno.env.get("PURGA_KEY");
  if (!key || key.length < 16 || req.headers.get("x-purga-key") !== key) return json({ error: "No autorizado" }, 401);
  const dias = Number(Deno.env.get("RETENCION_DIAS"));
  if (!Number.isInteger(dias) || dias < 30) return json({ error: "Retención no definida (RETENCION_DIAS >= 30)" }, 400);
  const simular = new URL(req.url).searchParams.get("simular") === "1";

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const corte = new Date(Date.now() - dias * 86_400_000).toISOString();

  const { data, error } = await sb.from("visitas").select("id,firma_path").lt("creado_en", corte).limit(500);
  if (error) { console.error(error); return json({ error: "Error consultando" }, 500); }
  if (simular || !data.length) return json({ simulacion: simular, corte, a_borrar: data.length });

  // 1) archivos de firma; 2) solo si se borraron, las filas (así no quedan firmas huérfanas)
  const rm = await sb.storage.from("firmas").remove(data.map((r: { firma_path: string }) => r.firma_path));
  if (rm.error) { console.error(rm.error); return json({ error: "No se pudieron borrar las firmas" }, 500); }
  const del = await sb.from("visitas").delete().in("id", data.map((r: { id: string }) => r.id));
  if (del.error) { console.error(del.error); return json({ error: "No se pudieron borrar los registros" }, 500); }
  await sb.from("intentos").delete().lt("creado_en", new Date(Date.now() - 86_400_000).toISOString());
  return json({ corte, borrados: data.length, quedan_posiblemente_mas: data.length === 500 });
});

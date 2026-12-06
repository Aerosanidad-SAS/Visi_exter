#!/usr/bin/env node
// Respaldo de visitas + firmas (el plan gratis de Supabase NO incluye copias de seguridad).
// Requiere Node 18+. No tiene dependencias.
//
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_KEY=<service_role> node scripts/respaldo.mjs ./respaldos
//
// Crea <destino>/AAAA-MM-DD/visitas.json y <destino>/AAAA-MM-DD/firmas/... (descarga solo las firmas que falten
// en el destino, así las ejecuciones diarias son rápidas). Programarlo a diario (cron / Programador de tareas) y
// copiar la carpeta a un almacenamiento de la empresa (SharePoint/OneDrive/NAS).
// La clave service_role da acceso total: guardarla solo en el servidor que ejecuta el respaldo.
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

const URL_ = (process.env.SUPABASE_URL || "").replace(/\/$/, ""), KEY = process.env.SUPABASE_SERVICE_KEY, DEST = process.argv[2];
if (!URL_ || !KEY || !DEST) { console.error("Uso: SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node respaldo.mjs <carpeta-destino>"); process.exit(2); }
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };

// 1) Todas las filas, paginadas
const rows = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${URL_}/rest/v1/visitas?select=*&order=creado_en.asc`, { headers: { ...H, Range: `${from}-${from + 999}`, "Range-Unit": "items" } });
  if (!r.ok && r.status !== 206) throw new Error(`visitas: ${r.status}`);
  const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
}
const dir = path.join(DEST, new Date().toISOString().slice(0, 10));
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "visitas.json"), JSON.stringify(rows, null, 1));

// 2) Firmas: se descargan las que no existan ya en el destino (carpeta común "firmas" para evitar duplicar)
const firmasDir = path.join(DEST, "firmas"); let nuevas = 0, faltan = 0;
for (const v of rows) {
  const f = path.join(firmasDir, v.firma_path);
  if (await access(f).then(() => true, () => false)) continue;
  const r = await fetch(`${URL_}/storage/v1/object/firmas/${v.firma_path.split("/").map(encodeURIComponent).join("/")}`, { headers: H });
  if (!r.ok) { faltan++; console.error("No se pudo bajar", v.firma_path, r.status); continue; }
  await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, Buffer.from(await r.arrayBuffer())); nuevas++;
}
console.log(`OK: ${rows.length} registros -> ${path.join(dir, "visitas.json")}; firmas nuevas: ${nuevas}; fallidas: ${faltan}`);
process.exit(faltan ? 1 : 0);

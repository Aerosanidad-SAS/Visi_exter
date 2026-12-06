# Control de ingreso de visitantes – digital (Aerosanidad SAS)

Reemplaza el formato en Excel "Registro Control de Visitantes". El visitante escanea un QR, llena el formulario y firma con el dedo desde su celular. Vigilancia ve los ingresos, marca la salida y exporta a CSV desde un panel.

```
web/                       Sitio estático (Cloudflare Pages / GitHub Pages)
  index.html               Formulario público con firma
  panel.html               Panel de vigilancia (login Microsoft/Entra) + exportar CSV
  aviso.html               Aviso de privacidad (BORRADOR: Sistemas + Jurídico)
  config.js                ÚNICO archivo a editar: código/versión/fecha, URLs, listas
supabase/
  schema.sql               Tablas, RLS, bucket privado de firmas
  functions/registrar/     Edge Function pública: valida, anti-abuso, guarda firma y hash
  functions/purgar/        Borrado por retención (apagado hasta definir RETENCION_DIAS)
scripts/respaldo.mjs       Respaldo diario de registros + firmas (el plan gratis no incluye copias)
docs/
  PENDIENTES.md            Lista de lo que falta para operar (por responsable)
  GUIA_DESPLIEGUE.md       Paso a paso para Sistemas
  MAPEO_EXCEL_A_DIGITAL.md Qué pasó con cada columna del Excel
```

## Seguridad (resumen)
- El rol anónimo no lee ni escribe nada: los registros entran solo por la Edge Function.
- Firmas en bucket privado; el panel las ve con URL firmada de 60 s.
- Hora del servidor, IP y hash SHA-256 por registro. Captcha (Turnstile) y límite de 30 intentos / 10 min por IP.
- Vigilancia solo puede actualizar carné, hora de salida y observaciones; no puede borrar ni insertar.
- Panel: solo correos listados en `usuarios_panel`. CSV protegido contra inyección de fórmulas.

## Probar el formulario en local (sin backend)
```
cd web && python3 -m http.server 8000     # abrir http://localhost:8000
```
Sin `REGISTRAR_URL` el formulario valida pero no envía.

## Estado de verificación (2026-11-24)
Probado: SQL/RLS en Postgres 16 real; funciones con Deno 2.9 real (tipos estrictos + ejecución HTTP, Supabase simulado); formulario y panel en Firefox; respaldo con servidor simulado.
**No probado:** Supabase real, login Microsoft real, Turnstile real, firma con dedo en celular real. Se cubre en el piloto.

Para poner en marcha: `docs/PENDIENTES.md` y `docs/GUIA_DESPLIEGUE.md`.

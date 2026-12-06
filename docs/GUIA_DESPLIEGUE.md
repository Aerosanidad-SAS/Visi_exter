# Guía de despliegue (para Sistemas)

Todo es gratis. Tiempo estimado: medio día. Orden recomendado. Los pasos de proveedores externos (Supabase, Entra, Cloudflare) siguen la documentación vigente al escribir esta guía; **verificar los nombres de menús** al hacerlo, porque cambian.

## 0. Requisitos
- Node 18+ y la CLI de Supabase: `npm i -g supabase` (o `npx supabase ...`).
- Cuenta en Supabase, Cloudflare y acceso de administrador al Entra ID (Microsoft 365) de la empresa.

## 1. Supabase
1. Crear proyecto (guardar la contraseña de la base). Elegir la región más cercana permitida y **anotarla** (va en el aviso de privacidad).
2. SQL Editor → pegar y ejecutar `supabase/schema.sql`.
3. Cargar quién puede entrar al panel (correos de la empresa):
   ```sql
   insert into public.usuarios_panel values ('oculto2@ejemplo.com','vigilancia'), ('oculto1@ejemplo.com','sst');
   ```
4. Auth → desactivar "Allow new users to sign up" (solo entran cuentas ya autorizadas por Entra + `usuarios_panel`).
5. Desplegar funciones:
   ```bash
   supabase login && supabase link --project-ref <REF>
   supabase functions deploy registrar --no-verify-jwt
   supabase secrets set ALLOWED_ORIGIN=https://<dominio-de-la-web>      # evita que otros sitios llamen la función
   ```
   La URL queda `https://<REF>.supabase.co/functions/v1/registrar` → va en `REGISTRAR_URL` de `web/config.js`.
6. Del panel de Supabase (Settings → API) copiar `Project URL` y la clave **anon** → `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `config.js`. **Nunca** poner la clave `service_role` en `web/`.

## 2. Captcha (Cloudflare Turnstile, gratis)
Crear un sitio Turnstile con el dominio de la web. La *sitekey* (pública) → `TURNSTILE_SITEKEY` en `config.js`; la *secret* → `supabase secrets set TURNSTILE_SECRET=...`.

## 3. Login del panel con Microsoft (Entra)
1. Entra admin center → App registrations → New registration. Cuentas: **solo este directorio** (single tenant). Redirect URI (Web): `https://<REF>.supabase.co/auth/v1/callback`.
2. Certificates & secrets → New client secret. Token configuration → agregar el claim opcional **email**.
3. Supabase → Auth → Providers → Azure: pegar Client ID, Secret y `Azure Tenant URL` = `https://login.microsoftonline.com/<TENANT-ID>/v2.0`.
4. Supabase → Auth → URL Configuration: agregar la URL de `panel.html` en Site URL / Redirect URLs.
> Supuesto sin verificar: que el proveedor Azure esté disponible en el plan gratis de Supabase. Si no lo estuviera, alternativa: Magic Link por correo (solo para correos que estén en `usuarios_panel`).

## 4. Publicar la web (Cloudflare Pages)
Workers & Pages → Create → Pages → **Upload assets** → subir la carpeta `web/`. (Alternativa: GitHub Pages.) **No usar Vercel Hobby** (solo uso no comercial).
Asignar un dominio de la empresa (p. ej. `visitas.aerosanidadsas.com`) y ponerlo en `ALLOWED_ORIGIN`.

## 5. Aviso a Teams (opcional)
Canal de Teams → Workflows → plantilla "Post to a channel when a webhook request is received" → copiar la URL → `supabase secrets set TEAMS_WEBHOOK_URL=...`. El mensaje no lleva documento ni firma.

## 6. QR y recepción
```bash
qrencode -o qr_visitantes.png -s 12 -m 2 "https://visitas.aerosanidadsas.com"     # sudo dnf install qrencode
```
Imprimir con el texto "Escanee para registrar su ingreso" y dejar una **tablet de respaldo** con la misma URL. Si alguien no puede firmar (discapacidad), vigilancia lo anota en Observaciones y registra el ingreso con su propia firma/nota.

## 7. Respaldo diario (obligatorio en plan gratis)
```bash
# crontab -e  (en un servidor de la empresa; la clave service_role solo vive ahí)
15 2 * * * SUPABASE_URL=https://<REF>.supabase.co SUPABASE_SERVICE_KEY=<service_role> node /ruta/scripts/respaldo.mjs /ruta/respaldos
```
Copiar la carpeta `respaldos/` a SharePoint/OneDrive/NAS. Además, al tocar la base a diario evita la **pausa por inactividad** de 1 semana del plan gratis (supuesto razonable, confirmar en el piloto).

## 8. Retención (cuando Jurídico defina el plazo)
```bash
supabase secrets set RETENCION_DIAS=<n> PURGA_KEY=$(openssl rand -hex 24)
supabase functions deploy purgar --no-verify-jwt
# primero en simulación (no borra):
curl -X POST -H "x-purga-key: <PURGA_KEY>" "https://<REF>.supabase.co/functions/v1/purgar?simular=1"
# luego programar diario sin ?simular=1
```
Mientras `RETENCION_DIAS` no exista, la función **no borra nada**.

## 9. Prueba de aceptación
- Escanear el QR en un Android y un iPhone: firmar con el dedo, enviar.
- En `panel.html` iniciar sesión, ver el ingreso y la firma, marcar salida, exportar CSV.
- Con un correo **no** listado en `usuarios_panel`: debe decir "Sin acceso".
- Desde otra pestaña sin sesión, intentar leer la tabla con la clave anon (`/rest/v1/visitas`): debe dar error de permiso.

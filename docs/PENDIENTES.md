# Pendientes antes de poner en marcha

Estado: el sistema está construido y probado en local, **sin publicar**. Falta lo siguiente. Pasos técnicos detallados en `GUIA_DESPLIEGUE.md`.

## 1. Control documental (Calidad / SST)
- [ ] Asignar **CÓDIGO**, **VERSIÓN** y **FECHA** del formato.
- [ ] Ponerlos en `web/config.js` (`FORMATO_CODIGO`, `FORMATO_VERSION`, `FORMATO_FECHA`). El banner amarillo del formulario desaparece solo.
- [ ] Revisar `docs/MAPEO_EXCEL_A_DIGITAL.md` y confirmar las listas de áreas y motivos.

## 2. Aviso de privacidad (responsables: **Sistemas + Jurídico**)
- [ ] Jurídico completa y aprueba `web/aviso.html` (NIT, dirección, correo de contacto, plazo de retención, proveedor/país de servidores, enlace a la política).
- [ ] Decidir si EPS/ARL son datos sensibles y la base legal para pedirlos (hoy solo se piden si el motivo es "Contratista / trabajo").
- [ ] Definir el **plazo de retención** (mín. 30 días). Sistemas lo configura con `RETENCION_DIAS` (ver guía, paso 8).
- [ ] Confirmar que la firma dibujada + aceptación expresa + evidencia técnica es suficiente (Decreto 2364/2012).
- [ ] Revisar si hace falta actualizar la política de tratamiento y el RNBD.
- [ ] Revisar si la autoridad aeroportuaria exige campos adicionales para zonas restringidas.
- [ ] Al aprobarse: quitar el recuadro "BORRADOR" de `aviso.html` y cambiar `AVISO_VERSION` en `config.js`.

## 3. Sistemas (puesta en marcha) — ver `GUIA_DESPLIEGUE.md`
- [ ] Proyecto Supabase + `schema.sql` + usuarios del panel.
- [ ] Desplegar `registrar` (y `purgar` cuando haya plazo de retención).
- [ ] Login Microsoft (Entra) para el panel.
- [ ] Turnstile, aviso a Teams (opcional).
- [ ] Publicar `web/` en Cloudflare Pages / GitHub Pages (no Vercel Hobby).
- [ ] **Respaldo diario programado** (`scripts/respaldo.mjs`) y copia a SharePoint/NAS.
- [ ] QR impreso en recepción + tablet de respaldo.

## 4. Pruebas y piloto
- [ ] Prueba de aceptación de la guía (paso 9): Android, iPhone, usuario sin acceso al panel.
- [ ] Piloto de 2 semanas en paralelo con el formato en papel.
- [ ] Capacitar a vigilancia en el panel (`panel.html`): marcar salida, carné, exportar CSV.
- [ ] Definir qué hacer si el visitante no puede firmar (propuesta: nota en Observaciones).

## Riesgos a vigilar
- Plan gratis de Supabase: se pausa tras 1 semana sin actividad y no hace copias → respaldo diario.
- Datos alojados fuera de Colombia → declararlo en el aviso (art. 26, Ley 1581).
- Dependencia de una sola persona de TI → documentar y tener un segundo administrador.

-- ============================================================
-- auditoria_endurecer.sql  (NO ejecutado: pegar a mano en el SQL Editor)
-- Correcciones de la auditoría de backend, solo cambios seguros:
--  6  es_panel() ya no la usa ninguna política: quitar EXECUTE.
--  17 visitas_before_update() no debe ser ejecutable por anon.
--  8  el panel no necesita ip ni user_agent: quitar SELECT a authenticated.
--  13 observaciones es inmutable: quitar el UPDATE que contradice el trigger.
--  9  un buzón de rol 'sede' debe tener sede.
-- Es idempotente. Al final hay verificación (solo lectura).
-- ============================================================
revoke execute on function public.es_panel() from authenticated, anon, public;
revoke execute on function public.visitas_before_update() from anon, authenticated, public;
revoke select (ip, user_agent) on public.visitas from authenticated;
revoke update (observaciones) on public.visitas from authenticated;

alter table public.usuarios_panel drop constraint if exists usuarios_panel_sede_obligatoria;
alter table public.usuarios_panel add constraint usuarios_panel_sede_obligatoria
  check (rol <> 'sede' or sede is not null);

-- Verificación (debe dar: es_panel_auth false, trigger_anon false, ip_auth false, obs_auth false, check true)
select jsonb_build_object(
  'es_panel_auth',  has_function_privilege('authenticated', 'public.es_panel()', 'EXECUTE'),
  'trigger_anon',   has_function_privilege('anon', 'public.visitas_before_update()', 'EXECUTE'),
  'ip_auth',        has_column_privilege('authenticated', 'public.visitas', 'ip', 'SELECT'),
  'obs_auth',       has_column_privilege('authenticated', 'public.visitas', 'observaciones', 'UPDATE'),
  'check_sede',     exists (select 1 from pg_constraint where conname = 'usuarios_panel_sede_obligatoria')
) as resumen;

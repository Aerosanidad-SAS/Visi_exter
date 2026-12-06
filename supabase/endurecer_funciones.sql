-- ============================================================
-- ENDURECIMIENTO: funciones SECURITY DEFINER expuestas a anon.
-- Hallazgo del asesor de Supabase (anon_security_definer_function_executable).
-- es_panel() la usan las políticas RLS: solo debe poder ejecutarla
-- el rol autenticado. rls_auto_enable() es función interna de Supabase:
-- nadie externo debe llamarla.
-- Seguro de ejecutar más de una vez. Pegar completo en el SQL Editor.
-- ============================================================
revoke execute on function public.es_panel() from anon, public;
grant  execute on function public.es_panel() to authenticated;

revoke execute on function public.rls_auto_enable() from anon, authenticated, public;

-- Verificación (debe dar: es_panel_anon false, es_panel_auth true, rls_anon false):
select jsonb_build_object(
  'es_panel_anon',  has_function_privilege('anon', 'public.es_panel()', 'EXECUTE'),
  'es_panel_auth',  has_function_privilege('authenticated', 'public.es_panel()', 'EXECUTE'),
  'rls_anon',       has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
) as resumen;

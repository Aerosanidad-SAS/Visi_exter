-- ============================================================
-- VERIFICACIÓN DE PERMISOS POR COLUMNA (solo lectura).
-- information_schema.role_table_grants no muestra los UPDATE por columna;
-- esta consulta sí. Ejecutar completo y pegar la celda "resumen".
-- ============================================================
select jsonb_pretty(jsonb_build_object(
  'update_authenticated_visitas', (
    select coalesce(jsonb_agg(column_name order by column_name), '[]')
    from information_schema.column_privileges
    where grantee = 'authenticated' and table_schema = 'public'
      and table_name = 'visitas' and privilege_type = 'UPDATE'),
  'update_anon_visitas', (
    select count(*) from information_schema.column_privileges
    where grantee = 'anon' and table_schema = 'public' and table_name = 'visitas'),
  'authenticated_puede_cambiar_nombres', has_column_privilege('authenticated', 'public.visitas', 'nombres', 'UPDATE'),
  'authenticated_puede_insertar', has_table_privilege('authenticated', 'public.visitas', 'INSERT'),
  'authenticated_puede_borrar', has_table_privilege('authenticated', 'public.visitas', 'DELETE'),
  'anon_puede_leer_visitas', has_table_privilege('anon', 'public.visitas', 'SELECT'),
  'anon_puede_leer_intentos', has_table_privilege('anon', 'public.intentos', 'SELECT')
)) as resumen;

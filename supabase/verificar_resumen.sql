-- ============================================================
-- RESUMEN DE VERIFICACIÓN (solo lectura, una sola celda de resultado)
-- Ejecutar, copiar la celda "resumen" completa y pegarla en el chat.
-- ============================================================
select jsonb_pretty(jsonb_build_object(
  'tablas', (select coalesce(jsonb_agg(table_name order by table_name), '[]')
             from information_schema.tables
             where table_schema = 'public' and table_name in ('visitas','usuarios_panel','intentos')),
  'rls', (select coalesce(jsonb_object_agg(relname, relrowsecurity), '{}')
          from pg_class where relnamespace = 'public'::regnamespace
          and relname in ('visitas','usuarios_panel','intentos')),
  'politicas', (select coalesce(jsonb_agg(tablename || '.' || policyname order by tablename, policyname), '[]')
                from pg_policies where schemaname = 'public'),
  'permisos_anon', (select coalesce(jsonb_agg(table_name || ':' || privilege_type order by table_name, privilege_type), '[]')
                    from information_schema.role_table_grants
                    where grantee = 'anon' and table_schema = 'public'),
  'permisos_authenticated', (select coalesce(jsonb_agg(table_name || ':' || privilege_type order by table_name, privilege_type), '[]')
                             from information_schema.role_table_grants
                             where grantee = 'authenticated' and table_schema = 'public'),
  'bucket_firmas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'public', public)), '[]')
                    from storage.buckets where id = 'firmas'),
  'checks_visitas', (select coalesce(jsonb_agg(conname order by conname), '[]')
                     from pg_constraint where conrelid = 'public.visitas'::regclass and contype = 'c'),
  'funcion_es_panel', (select coalesce(jsonb_agg(jsonb_build_object('nombre', proname, 'security_definer', prosecdef)), '[]')
                       from pg_proc where proname = 'es_panel' and pronamespace = 'public'::regnamespace),
  'registros_visitas', (select count(*) from public.visitas),
  'usuarios_panel', (select count(*) from public.usuarios_panel)
)) as resumen;

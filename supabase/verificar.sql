-- ============================================================
-- VERIFICACIÓN (solo lectura). Ejecutar DESPUÉS de schema.sql.
-- Cada consulta devuelve una fila por revisión; "esperado" indica qué debe salir.
-- ============================================================

-- 1) Tablas creadas (esperado: intentos, usuarios_panel, visitas)
select 'tablas' as revision, string_agg(table_name, ', ' order by table_name) as resultado
from information_schema.tables
where table_schema = 'public' and table_name in ('visitas', 'usuarios_panel', 'intentos');

-- 2) RLS activo en las tres tablas (esperado: las tres en true)
select 'rls_activo' as revision, string_agg(relname || '=' || relrowsecurity::text, ', ' order by relname) as resultado
from pg_class where relnamespace = 'public'::regnamespace and relname in ('visitas', 'usuarios_panel', 'intentos');

-- 3) Políticas (esperado: panel_select y panel_update, ambas sobre visitas)
select 'politicas' as revision, string_agg(tablename || '.' || policyname, ', ') as resultado
from pg_policies where schemaname = 'public';

-- 4) Permisos del rol anónimo (esperado: NINGUNO sobre visitas, usuarios_panel e intentos)
select 'permisos_anon' as revision,
       coalesce(string_agg(table_name || ':' || privilege_type, ', '), 'ninguno') as resultado
from information_schema.role_table_grants
where grantee = 'anon' and table_schema = 'public';

-- 5) Permisos del rol autenticado (esperado: solo SELECT y UPDATE en visitas; UPDATE solo de 4 columnas)
select 'permisos_authenticated' as revision,
       coalesce(string_agg(table_name || ':' || privilege_type, ', '), 'ninguno') as resultado
from information_schema.role_table_grants
where grantee = 'authenticated' and table_schema = 'public';

-- 6) Bucket de firmas PRIVADO (esperado: firmas | public = false)
select 'bucket_firmas' as revision,
       coalesce(string_agg(id || ' | public=' || public::text, ', '), 'NO EXISTE') as resultado
from storage.buckets where id = 'firmas';

-- 7) Restricciones CHECK de visitas (esperado: documento, tipo, nombres, acepta_datos, acepta_firma)
select 'checks_visitas' as revision, string_agg(conname, ', ' order by conname) as resultado
from pg_constraint where conrelid = 'public.visitas'::regclass and contype = 'c';

-- 8) Conteo de registros (esperado: 0 en una base nueva)
select 'registros_visitas' as revision, count(*)::text as resultado from public.visitas;

-- 9) Función es_panel existe y es SECURITY DEFINER (esperado: es_panel | true)
select 'funcion_es_panel' as revision,
       coalesce(string_agg(proname || ' | secdef=' || prosecdef::text, ', '), 'NO EXISTE') as resultado
from pg_proc where proname = 'es_panel' and pronamespace = 'public'::regnamespace;

-- 10) Lista de correos del panel (esperado: vacía hasta que Sistemas la cargue)
select 'usuarios_panel' as revision, count(*)::text as resultado from public.usuarios_panel;

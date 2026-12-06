-- ============================================================
-- VERIFICACIÓN de permisos del rol service_role (solo lectura).
-- La función "registrar" usa service_role para visitas, intentos y firmas.
-- Si falta algún permiso, el límite de intentos puede fallar en silencio.
-- Ejecutar completo y pegar la celda "resumen".
-- ============================================================
select jsonb_pretty(jsonb_build_object(
  'visitas', jsonb_build_object(
     'select', has_table_privilege('service_role', 'public.visitas', 'SELECT'),
     'insert', has_table_privilege('service_role', 'public.visitas', 'INSERT'),
     'update', has_table_privilege('service_role', 'public.visitas', 'UPDATE'),
     'delete', has_table_privilege('service_role', 'public.visitas', 'DELETE')),
  'intentos', jsonb_build_object(
     'select', has_table_privilege('service_role', 'public.intentos', 'SELECT'),
     'insert', has_table_privilege('service_role', 'public.intentos', 'INSERT'),
     'delete', has_table_privilege('service_role', 'public.intentos', 'DELETE')),
  'filas_intentos', (select count(*) from public.intentos),
  'registros_de_prueba', (select count(*) from public.visitas where nombres ilike 'PRUEBA%'),
  'total_visitas', (select count(*) from public.visitas)
)) as resumen;

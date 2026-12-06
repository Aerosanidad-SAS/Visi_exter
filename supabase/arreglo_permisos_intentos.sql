-- ============================================================
-- ARREGLO: permisos de service_role sobre intentos y visitas.
-- Sin esto, el límite de intentos de la función "registrar" no funciona
-- (la función ignora el error en silencio).
-- Ejecutar completo en el SQL Editor. Es seguro ejecutarlo más de una vez.
-- ============================================================
grant select, insert, update, delete on public.visitas to service_role;
grant select, insert, delete on public.intentos to service_role;

-- Verificación inmediata (debe devolver true en todo):
select jsonb_build_object(
  'intentos_select', has_table_privilege('service_role', 'public.intentos', 'SELECT'),
  'intentos_insert', has_table_privilege('service_role', 'public.intentos', 'INSERT'),
  'visitas_insert',  has_table_privilege('service_role', 'public.visitas', 'INSERT')
) as resumen;

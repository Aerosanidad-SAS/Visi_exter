-- ============================================================
-- firma_por_funcion.sql  (NO ejecutado: pegar a mano en el SQL Editor)
-- Ejecutar DESPUÉS de desplegar la función "firma" y de publicar el panel.
-- Quita la lectura directa de firmas para el panel: ahora solo se abren por la función,
-- que valida el acceso y registra la auditoría en auditoria_firmas.
-- ============================================================
drop policy if exists firmas_panel_select on storage.objects;

-- Verificación (debe dar: policy_firmas 0, y el resto sin cambios)
select jsonb_build_object(
  'policy_firmas', (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'firmas_panel_select'),
  'auditoria_anon', has_table_privilege('anon', 'public.auditoria_firmas', 'select'),
  'auditoria_auth', has_table_privilege('authenticated', 'public.auditoria_firmas', 'select')
) as resumen;

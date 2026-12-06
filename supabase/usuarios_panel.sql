-- PLANTILLA: reemplace los correos de ejemplo por los de la empresa antes de ejecutar.
-- La copia con los correos reales queda solo en el equipo local (usuarios_panel.local.sql, no se sube).
-- ============================================================
-- Usuarios autorizados para el panel de vigilancia.
-- Ejecutar en SQL Editor del proyecto dunndzebmaodoremater.
-- Solo estos correos pueden ver los registros tras iniciar sesión con Microsoft.
-- El rol es solo una etiqueta: hoy todos tienen el mismo acceso al panel.
-- ============================================================
insert into public.usuarios_panel (email, rol) values
  ('correo1@ejemplo.com', 'admin'),
  ('correo2@ejemplo.com', 'admin'),
  ('correo3@ejemplo.com', 'admin'),
  ('correo4@ejemplo.com', 'sst')
on conflict (email) do update set rol = excluded.rol;

-- Verificación (debe devolver 4):
select count(*) as usuarios_autorizados from public.usuarios_panel;

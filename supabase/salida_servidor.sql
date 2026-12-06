-- ============================================================
-- salida_servidor.sql  (NO ejecutado: pegar a mano en el SQL Editor)
-- Proyecto: dunndzebmaodoremater
-- Puntos 7 de la auditoría:
--   A) La hora de salida la fija la BASE (now()), no el navegador.
--   B) observaciones no se puede cambiar después de creado el registro.
--   C) Tabla auditoria_firmas (quién abrió qué firma), ilegible y no escribible por el cliente.
-- Es idempotente: se puede ejecutar más de una vez.
-- ============================================================

-- ---------- A + B: trigger BEFORE UPDATE en visitas ----------
create or replace function public.visitas_before_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- B) observaciones queda congelada tras el INSERT.
  if new.observaciones is distinct from old.observaciones then
    raise exception 'observaciones no se puede modificar una vez creado el registro'
      using errcode = '42501';
  end if;

  -- A) hora_salida: solo puede pasar de NULL a un valor, y el valor lo pone el servidor.
  if old.hora_salida is null and new.hora_salida is not null then
    new.hora_salida := now();                                   -- ignora lo que mande el navegador
    new.salida_registrada_por := coalesce(auth.jwt() ->> 'email', new.salida_registrada_por);
  elsif new.hora_salida is distinct from old.hora_salida then
    raise exception 'hora_salida ya fue registrada y no se puede modificar'
      using errcode = '42501';
  elsif new.salida_registrada_por is distinct from old.salida_registrada_por then
    raise exception 'salida_registrada_por no se puede modificar'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_visitas_before_update on public.visitas;
create trigger trg_visitas_before_update
  before update on public.visitas
  for each row execute function public.visitas_before_update();

-- ---------- C: auditoría de acceso a firmas ----------
create table if not exists public.auditoria_firmas (
  id         uuid primary key default gen_random_uuid(),
  creado_en  timestamptz not null default now(),
  usuario    text not null,          -- correo tomado del JWT en el servidor, nunca enviado por el cliente
  visita_id  uuid not null
);
create index if not exists auditoria_firmas_visita_idx on public.auditoria_firmas (visita_id, creado_en desc);

alter table public.auditoria_firmas enable row level security;
-- Sin ninguna policy para anon/authenticated => no pueden leer ni escribir (RLS deniega por defecto).
revoke all on public.auditoria_firmas from anon, authenticated;
grant select, insert on public.auditoria_firmas to service_role;

-- IMPORTANTE: el panel NO debe escribir en esta tabla directamente. La escritura debe hacerla:
--   (1) una Edge Function (service_role) que registre la fila y devuelva la URL firmada, o
--   (2) una función SECURITY DEFINER que tome el usuario de auth.jwt() (nunca de un parámetro).
-- Con (2) el cliente podría omitir la llamada y abrir la firma igual; solo (1) lo garantiza,
-- porque el bucket "firmas" tiene hoy una policy de SELECT para el panel (firmas_panel_select).
-- Ejemplo opcional de (2), NO se crea hasta que se decida (descomentar para usarlo):
--
-- create or replace function public.registrar_acceso_firma(p_visita_id uuid)
-- returns void language plpgsql security definer set search_path = public, pg_temp as $f$
-- begin
--   if not public.es_panel() then raise exception 'no autorizado' using errcode = '42501'; end if;
--   insert into public.auditoria_firmas (usuario, visita_id) values (auth.jwt() ->> 'email', p_visita_id);
-- end $f$;
-- revoke all on function public.registrar_acceso_firma(uuid) from public, anon;
-- grant execute on function public.registrar_acceso_firma(uuid) to authenticated;

-- ---------- Verificación (solo lectura) ----------
select
  (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
     where c.relname = 'visitas' and t.tgname = 'trg_visitas_before_update' and not t.tgisinternal) as trigger_visitas,   -- debe ser 1
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'visitas_before_update') as funcion_visitas,                              -- debe ser 1
  (select relrowsecurity from pg_class where oid = 'public.auditoria_firmas'::regclass) as rls_auditoria,                  -- debe ser true
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'auditoria_firmas') as policies_auditoria, -- debe ser 0
  has_table_privilege('anon', 'public.auditoria_firmas', 'select')          as anon_lee,            -- debe ser false
  has_table_privilege('authenticated', 'public.auditoria_firmas', 'select') as authenticated_lee,   -- debe ser false
  has_table_privilege('authenticated', 'public.auditoria_firmas', 'insert') as authenticated_escribe; -- debe ser false

-- ============================================================
-- sedes.sql  (YA APLICADO en dunndzebmaodoremater, guardado como registro)
-- Separación del panel por sedes:
--  - Tabla sedes (15). visitas.sede. usuarios_panel.sede (nulo = ve todas las sedes).
--  - Cuentas globales (sin sede): sistemas, tecnicosistemas, auxiliarsst, sst.
--  - Buzones de sede (rol 'sede'): solo ven su sede.
--  - Políticas RLS de visitas y del bucket firmas filtradas por panel_puede_ver(sede).
-- Los buzones de sede se cargan aquí; no hay correos personales en este archivo.
-- ============================================================
create table if not exists public.sedes (codigo text primary key, nombre text not null);
insert into public.sedes (codigo, nombre) values
 ('corozal','Corozal'),('medellin','Medellín'),('barrancabermeja','Barrancabermeja'),('barranquilla','Barranquilla'),
 ('bucaramanga','Bucaramanga'),('cali','Cali'),('carepa','Carepa'),('cartagena','Cartagena'),('cucuta','Cúcuta'),
 ('monteria','Montería'),('quibdo','Quibdó'),('riohacha','Riohacha'),('rionegro','Rionegro'),('santamarta','Santa Marta'),
 ('valledupar','Valledupar')
on conflict (codigo) do nothing;
alter table public.sedes enable row level security;
revoke all on public.sedes from anon, authenticated;
grant select on public.sedes to service_role;

alter table public.visitas add column if not exists sede text references public.sedes(codigo);
create index if not exists visitas_sede_idx on public.visitas (sede, creado_en desc);

alter table public.usuarios_panel add column if not exists sede text references public.sedes(codigo);
alter table public.usuarios_panel drop constraint if exists usuarios_panel_rol_check;
alter table public.usuarios_panel add constraint usuarios_panel_rol_check check (rol in ('vigilancia','sst','admin','sede'));

-- Buzones de sede: ya están cargados en usuarios_panel con rol 'sede' y su sede (15 filas).
-- Los correos no se versionan aquí; la lista vive en la base y en docs/SEDES_PLAN.md (local).

create or replace function public.panel_puede_ver(p_sede text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.usuarios_panel u
    where lower(u.email) = lower(auth.jwt() ->> 'email')
      and (u.sede is null or u.sede = p_sede)
  );
$$;
revoke execute on function public.panel_puede_ver(text) from anon, public;
grant  execute on function public.panel_puede_ver(text) to authenticated;

drop policy if exists panel_select on public.visitas;
create policy panel_select on public.visitas for select to authenticated using (public.panel_puede_ver(sede));
drop policy if exists panel_update on public.visitas;
create policy panel_update on public.visitas for update to authenticated
  using (public.panel_puede_ver(sede)) with check (public.panel_puede_ver(sede));

drop policy if exists firmas_panel_select on storage.objects;
create policy firmas_panel_select on storage.objects for select to authenticated
  using (bucket_id = 'firmas' and exists (
    select 1 from public.visitas v where v.firma_path = storage.objects.name and public.panel_puede_ver(v.sede)));

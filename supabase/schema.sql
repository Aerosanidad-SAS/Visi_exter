-- ============================================================
-- Esquema Supabase: Control de ingreso de visitantes (Aerosanidad SAS)
-- Ejecutar completo en SQL Editor. Seguro: el rol anónimo NO accede a nada;
-- los registros solo entran por la Edge Function "registrar" (service_role).
-- ============================================================

create table if not exists public.visitas (
  id               uuid primary key default gen_random_uuid(),
  creado_en        timestamptz not null default now(),      -- hora del SERVIDOR (no del celular)
  tipo_documento   text not null check (tipo_documento in ('CC','CE','PA','PPT','TI')),
  documento        text not null check (documento ~ '^[A-Za-z0-9]{5,20}$'),
  nombres          text not null check (char_length(nombres) between 3 and 120),
  empresa          text,
  area             text not null,
  persona_visitada text not null,
  motivo           text not null,
  eps              text,                                    -- solo contratistas
  arl              text,                                    -- solo contratistas
  observaciones    text,
  firma_path       text not null,                           -- ruta en bucket privado "firmas"
  acepta_datos     boolean not null check (acepta_datos),
  acepta_firma     boolean not null check (acepta_firma),
  aviso_version    text not null,
  formato_codigo   text not null,
  formato_version  text not null,
  hash_registro    text not null,                           -- SHA-256 de datos + firma
  ip               text,
  user_agent       text,
  -- lo diligencia vigilancia desde el panel:
  carne            text,
  hora_salida      timestamptz,
  salida_registrada_por text
);
create index if not exists visitas_creado_idx on public.visitas (creado_en desc);
create index if not exists visitas_doc_idx on public.visitas (documento);

-- Usuarios del panel (correos de la empresa que inician sesión con Microsoft/Entra)
create table if not exists public.usuarios_panel (
  email text primary key,
  rol   text not null check (rol in ('vigilancia','sst','admin'))
);

alter table public.visitas enable row level security;
alter table public.usuarios_panel enable row level security;

create or replace function public.es_panel() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios_panel where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

drop policy if exists panel_select on public.visitas;
create policy panel_select on public.visitas for select to authenticated using (public.es_panel());
drop policy if exists panel_update on public.visitas;
create policy panel_update on public.visitas for update to authenticated using (public.es_panel()) with check (public.es_panel());

-- Sin INSERT/DELETE para nadie salvo service_role. UPDATE solo en columnas de salida:
revoke all on public.visitas from anon, authenticated;
grant select on public.visitas to authenticated;
grant update (carne, hora_salida, salida_registrada_por, observaciones) on public.visitas to authenticated;
revoke all on public.usuarios_panel from anon, authenticated;

-- Bucket privado de firmas
insert into storage.buckets (id, name, public) values ('firmas', 'firmas', false) on conflict (id) do nothing;
drop policy if exists firmas_panel_select on storage.objects;
create policy firmas_panel_select on storage.objects for select to authenticated
  using (bucket_id = 'firmas' and public.es_panel());

-- Anti-abuso: intentos por IP (lo usa la Edge Function)
create table if not exists public.intentos (ip text, creado_en timestamptz default now());
alter table public.intentos enable row level security;
revoke all on public.intentos from anon, authenticated;
-- Permisos del servicio que usa la Edge Function "registrar" (faltaban en la primera versión)
grant select, insert, update, delete on public.visitas to service_role;
grant select, insert, delete on public.intentos to service_role;
create index if not exists intentos_idx on public.intentos (ip, creado_en desc);

-- Alta de usuarios del panel (EJEMPLO, cambiar correos):
-- insert into public.usuarios_panel values ('vigilante@ejemplo.com','vigilancia');

-- RETENCIÓN: el plazo lo define Jurídico (ver docs/PENDIENTES.md). Cuando se defina, programar
-- el borrado de filas vencidas Y de los archivos del bucket (borrar archivos vía API de Storage).

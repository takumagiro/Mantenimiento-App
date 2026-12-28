-- Mediciones de combustible (diésel y GLP) por tanque.
create table combustible_mediciones (
  id uuid primary key,                       -- generado en el dispositivo (evita duplicados)
  tanque text not null,
  combustible text not null check (combustible in ('diesel', 'glp')),
  diametro_m numeric not null, longitud_m numeric not null, nivel_m numeric not null,
  litros numeric not null, capacidad_litros numeric not null,
  usuario_id uuid not null default auth.uid() references perfiles,
  nombre_usuario text not null,
  fecha_hora_registro timestamptz not null,
  observaciones text,
  sincronizado_en timestamptz not null default now()
);
alter table combustible_mediciones enable row level security;
create policy med_ver on combustible_mediciones for select using (usuario_id = auth.uid() or es_supervisor());
create policy med_crear on combustible_mediciones for insert with check (usuario_id = auth.uid() and es_activo());
create policy med_actualizar on combustible_mediciones for update using (usuario_id = auth.uid() and es_activo());

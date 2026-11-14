-- =====================================================================
-- TECHCELL – estrutura do banco
-- =====================================================================

create extension if not exists citext with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------- utilidades ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- configurações da loja ----------
create table public.settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger settings_updated before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------- perfis ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext,
  full_name text,
  phone text,
  cpf text,
  role text not null default 'customer'
    check (role in ('customer', 'atendente', 'gerente', 'admin')),
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('atendente', 'gerente', 'admin') from public.profiles where id = auth.uid()), false)
$$;
create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('gerente', 'admin') from public.profiles where id = auth.uid()), false)
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

-- cria o perfil quando alguém se cadastra
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone, marketing_opt_in)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    coalesce((new.raw_user_meta_data ->> 'marketing_opt_in')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------- catálogo ----------
create table public.categories (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  image text,
  icon text,
  position int not null default 0,
  in_menu boolean not null default true,
  active boolean not null default true
);

create table public.devices (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  brand text not null,
  name text not null,
  port text not null default 'usb-c' check (port in ('usb-c', 'lightning')),
  magsafe boolean not null default false,
  position int not null default 0,
  active boolean not null default true
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(name) between 2 and 140),
  brand text,
  model text,
  price numeric(10, 2) not null check (price >= 0),
  compare_at numeric(10, 2) check (compare_at is null or compare_at >= 0),
  short text,
  description text,
  highlights text[] not null default '{}',
  specs jsonb not null default '[]',
  warnings text[] not null default '{}',
  in_box text[] not null default '{}',
  badges text[] not null default '{}',
  tags text[] not null default '{}',
  images text[] not null default '{}',
  video_url text,
  compat_mode text not null default 'universal' check (compat_mode in ('universal', 'devices', 'device')),
  compat_note text,
  requires_model boolean not null default false,
  featured boolean not null default false,
  active boolean not null default true,
  manual_rank int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger products_updated before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_categories (
  product_id uuid not null references public.products (id) on delete cascade,
  category_slug text not null references public.categories (slug) on update cascade on delete cascade,
  position int not null default 0,
  primary key (product_id, category_slug)
);

create table public.product_devices (
  product_id uuid not null references public.products (id) on delete cascade,
  device_id text not null references public.devices (id) on update cascade on delete cascade,
  primary key (product_id, device_id)
);

create table public.product_colors (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  hex text not null default '#888888',
  images text[] not null default '{}',
  position int not null default 0,
  unique (product_id, name)
);

create table public.product_storage (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  price_delta numeric(10, 2) not null default 0,
  position int not null default 0,
  unique (product_id, label)
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  color text,
  storage text,
  device_id text references public.devices (id) on update cascade on delete cascade,
  stock int not null default 0 check (stock >= 0),
  low_stock_threshold int not null default 3,
  sku text,
  created_at timestamptz not null default now()
);
create unique index product_variants_combo on public.product_variants
  (product_id, coalesce(color, ''), coalesce(storage, ''), coalesce(device_id, ''));
create index product_variants_product on public.product_variants (product_id);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  delta int not null,
  balance int,
  reason text not null check (reason in ('entrada', 'saida', 'venda', 'cancelamento', 'ajuste', 'devolucao')),
  note text,
  order_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_variant on public.stock_movements (variant_id, created_at desc);

-- ---------- cupons ----------
create table public.coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{3,30}$'),
  description text,
  kind text not null default 'percent' check (kind in ('percent', 'fixed')),
  value numeric(10, 2) not null check (value > 0),
  min_subtotal numeric(10, 2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int check (usage_limit is null or usage_limit > 0),
  used_count int not null default 0,
  category_slug text references public.categories (slug) on update cascade on delete set null,
  product_id uuid references public.products (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 90)
);

-- ---------- pedidos ----------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'novo' check (status in
    ('novo', 'confirmado', 'pago', 'separacao', 'enviado', 'entregue', 'cancelado', 'devolucao_solicitada', 'devolvido')),
  payment_status text not null default 'pendente' check (payment_status in ('pendente', 'pago', 'estornado')),
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  customer_cpf text,
  delivery_method text not null check (delivery_method in ('entrega', 'retirada')),
  address jsonb,
  shipping_label text,
  shipping_cost numeric(10, 2),
  payment_method text not null check (payment_method in ('pix', 'credito', 'debito', 'dinheiro')),
  installments int not null default 1 check (installments between 1 and 24),
  change_for text,
  coupon_code text,
  subtotal numeric(10, 2) not null,
  coupon_discount numeric(10, 2) not null default 0,
  pix_discount numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  notes text,
  tracking_code text,
  tracking_url text,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  paid_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz
);
create index orders_user on public.orders (user_id, created_at desc);
create index orders_status on public.orders (status, created_at desc);
create index orders_phone on public.orders (customer_phone);
create trigger orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  slug text,
  name text not null,
  image text,
  color text,
  storage text,
  device_id text,
  device_label text,
  unit_price numeric(10, 2) not null,
  qty int not null check (qty between 1 and 50),
  line_total numeric(10, 2) not null
);
create index order_items_order on public.order_items (order_id);
create index order_items_product on public.order_items (product_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null,
  note text,
  visible_to_customer boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_events_order on public.order_events (order_id, created_at);

create table public.order_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('cancelamento', 'devolucao', 'troca', 'suporte')),
  message text not null check (length(message) between 3 and 2000),
  status text not null default 'aberta' check (status in ('aberta', 'em_andamento', 'resolvida', 'recusada')),
  response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger order_requests_updated before update on public.order_requests
  for each row execute function public.set_updated_at();

-- ---------- conta do cliente ----------
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  label text not null default 'Casa',
  cep text not null,
  street text not null,
  number text not null,
  complement text,
  district text not null,
  city text not null,
  state text not null check (length(state) = 2),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user on public.addresses (user_id);

create table public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.cart_items (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  qty int not null check (qty between 1 and 50),
  updated_at timestamptz not null default now(),
  primary key (user_id, variant_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  rating int not null check (rating between 1 and 5),
  title text check (title is null or length(title) <= 120),
  body text check (body is null or length(body) <= 3000),
  photos text[] not null default '{}',
  verified boolean not null default false,
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'rejeitada')),
  reply text,
  moderated_by uuid references auth.users (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product on public.reviews (product_id, status);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  name text,
  phone text,
  email extensions.citext,
  created_at timestamptz not null default now(),
  available_at timestamptz,
  notified_at timestamptz,
  check (phone is not null or email is not null or user_id is not null)
);

create table public.newsletter_subscribers (
  email extensions.citext primary key,
  name text,
  consent_text text not null,
  consent_at timestamptz not null default now(),
  source text,
  unsubscribed_at timestamptz
);

-- ---------- conteúdo da página inicial ----------
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null default 'hero' check (placement in ('hero', 'promo')),
  eyebrow text,
  title text not null,
  subtitle text,
  cta_label text,
  cta_link text,
  secondary_label text,
  secondary_link text,
  image text not null,
  image_mobile text,
  badge text,
  position int not null default 0,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.inspirations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image text not null,
  link text not null,
  position int not null default 0,
  active boolean not null default true
);

-- ---------- auditoria ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created on public.audit_log (created_at desc);

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (actor, actor_email, action, entity, entity_id, details)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), p_action, p_entity, p_entity_id, p_details);
end $$;
revoke all on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  v_id := coalesce(
    to_jsonb(coalesce(new, old)) ->> 'id',
    to_jsonb(coalesce(new, old)) ->> 'slug',
    to_jsonb(coalesce(new, old)) ->> 'code',
    to_jsonb(coalesce(new, old)) ->> 'key'
  );
  perform public.write_audit(lower(tg_op), tg_table_name, v_id,
    case when tg_op = 'DELETE' then to_jsonb(old) else null end);
  return coalesce(new, old);
end $$;

create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_trigger();
create trigger audit_coupons after insert or update or delete on public.coupons
  for each row execute function public.audit_trigger();
create trigger audit_settings after insert or update or delete on public.settings
  for each row execute function public.audit_trigger();
create trigger audit_banners after insert or update or delete on public.banners
  for each row execute function public.audit_trigger();
create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.audit_trigger();

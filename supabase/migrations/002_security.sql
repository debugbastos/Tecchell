-- =====================================================================
-- TECHCELL – segurança (RLS), permissões e armazenamento de imagens
-- =====================================================================

alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.devices enable row level security;
alter table public.products enable row level security;
alter table public.product_categories enable row level security;
alter table public.product_devices enable row level security;
alter table public.product_colors enable row level security;
alter table public.product_storage enable row level security;
alter table public.product_variants enable row level security;
alter table public.stock_movements enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.order_requests enable row level security;
alter table public.addresses enable row level security;
alter table public.favorites enable row level security;
alter table public.cart_items enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.stock_alerts enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.banners enable row level security;
alter table public.inspirations enable row level security;
alter table public.audit_log enable row level security;

-- ---------- configurações ----------
create policy settings_read on public.settings for select using (is_public or public.is_admin());
create policy settings_write on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- ---------- perfis: o cliente só altera os próprios dados básicos ----------
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (full_name, phone, cpf, marketing_opt_in) on public.profiles to authenticated;

-- ---------- catálogo: leitura pública, escrita pela gerência ----------
create policy categories_read on public.categories for select using (active or public.is_staff());
create policy categories_write on public.categories for all using (public.is_manager()) with check (public.is_manager());

create policy devices_read on public.devices for select using (active or public.is_staff());
create policy devices_write on public.devices for all using (public.is_manager()) with check (public.is_manager());

create policy products_read on public.products for select using (active or public.is_staff());
create policy products_write on public.products for all using (public.is_manager()) with check (public.is_manager());

create policy product_categories_read on public.product_categories for select using (true);
create policy product_categories_write on public.product_categories for all using (public.is_manager()) with check (public.is_manager());
create policy product_devices_read on public.product_devices for select using (true);
create policy product_devices_write on public.product_devices for all using (public.is_manager()) with check (public.is_manager());
create policy product_colors_read on public.product_colors for select using (true);
create policy product_colors_write on public.product_colors for all using (public.is_manager()) with check (public.is_manager());
create policy product_storage_read on public.product_storage for select using (true);
create policy product_storage_write on public.product_storage for all using (public.is_manager()) with check (public.is_manager());
create policy product_variants_read on public.product_variants for select using (true);
create policy product_variants_write on public.product_variants for all using (public.is_manager()) with check (public.is_manager());

create policy stock_movements_read on public.stock_movements for select using (public.is_staff());

-- toda mudança de estoque fica registrada, mesmo se feita direto na tabela
create or replace function public.log_stock_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock is distinct from old.stock and coalesce(current_setting('techcell.skip_movement', true), '') <> 'on' then
    insert into public.stock_movements (variant_id, product_id, delta, balance, reason, note, created_by)
    values (new.id, new.product_id, new.stock - old.stock, new.stock, 'ajuste', 'Alteração direta no cadastro', auth.uid());
  end if;
  return new;
end $$;
create trigger product_variants_stock_log after update of stock on public.product_variants
  for each row execute function public.log_stock_change();

-- ---------- cupons: códigos não ficam públicos ----------
create policy coupons_staff_read on public.coupons for select using (public.is_staff());
create policy coupons_write on public.coupons for all using (public.is_manager()) with check (public.is_manager());

-- ---------- pedidos: criados só pela função place_order ----------
create policy orders_read on public.orders for select using (user_id = auth.uid() or public.is_staff());
create policy order_items_read on public.order_items for select using (
  public.is_staff() or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);
create policy order_events_read on public.order_events for select using (
  public.is_staff() or (visible_to_customer and exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()))
);
create policy order_requests_read on public.order_requests for select using (user_id = auth.uid() or public.is_staff());
create policy order_requests_staff_update on public.order_requests for update using (public.is_staff()) with check (public.is_staff());

-- ---------- conta do cliente ----------
create policy addresses_own on public.addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy favorites_own on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_own on public.cart_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_staff_read on public.cart_items for select using (public.is_staff());

create policy reviews_read on public.reviews for select using (status = 'aprovada' or user_id = auth.uid() or public.is_staff());
create policy reviews_moderate on public.reviews for update using (public.is_staff()) with check (public.is_staff());
create policy reviews_delete on public.reviews for delete using (user_id = auth.uid() or public.is_manager());

create policy notifications_own_read on public.notifications for select using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete using (user_id = auth.uid());
revoke update on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

create policy stock_alerts_read on public.stock_alerts for select using (user_id = auth.uid() or public.is_staff());
create policy stock_alerts_staff on public.stock_alerts for update using (public.is_staff()) with check (public.is_staff());
create policy stock_alerts_delete on public.stock_alerts for delete using (user_id = auth.uid() or public.is_staff());

create policy newsletter_staff on public.newsletter_subscribers for select using (public.is_staff());
create policy newsletter_manager on public.newsletter_subscribers for delete using (public.is_manager());
create policy newsletter_manager_update on public.newsletter_subscribers for update using (public.is_manager()) with check (public.is_manager());

-- ---------- conteúdo ----------
create policy banners_read on public.banners for select using (
  (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or public.is_staff()
);
create policy banners_write on public.banners for all using (public.is_manager()) with check (public.is_manager());
create policy inspirations_read on public.inspirations for select using (active or public.is_staff());
create policy inspirations_write on public.inspirations for all using (public.is_manager()) with check (public.is_manager());

create policy audit_read on public.audit_log for select using (public.is_admin());

-- ---------- imagens (Supabase Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4'])
on conflict (id) do nothing;

create policy media_public_read on storage.objects for select using (bucket_id = 'media');
create policy media_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (
    public.is_manager() or (name like 'reviews/' || auth.uid()::text || '/%')
  ));
create policy media_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_manager());
create policy media_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (public.is_manager() or (name like 'reviews/' || auth.uid()::text || '/%')));

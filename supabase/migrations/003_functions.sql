-- =====================================================================
-- TECHCELL – regras de negócio (funções chamadas pelo site e pelo painel)
-- =====================================================================

-- ---------- auxiliares internas ----------
create or replace function public._digits(t text)
returns text language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

create or replace function public._brl(n numeric)
returns text language sql immutable as $$ select 'R$ ' || replace(to_char(coalesce(n, 0), 'FM999999990.00'), '.', ',') $$;

create or replace function public._setting(k text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.settings where key = k
$$;

create or replace function public._valid_cpf(p text)
returns boolean language plpgsql immutable as $$
declare
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  s int; r int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  s := 0;
  for i in 1..9 loop s := s + substr(d, i, 1)::int * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> substr(d, 10, 1)::int then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + substr(d, i, 1)::int * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = substr(d, 11, 1)::int;
end $$;

create or replace function public._status_label(s text)
returns text language sql immutable as $$
  select case s
    when 'novo' then 'aguardando confirmação'
    when 'confirmado' then 'confirmado'
    when 'pago' then 'pagamento aprovado'
    when 'separacao' then 'em separação'
    when 'enviado' then 'enviado'
    when 'entregue' then 'entregue'
    when 'cancelado' then 'cancelado'
    when 'devolucao_solicitada' then 'devolução solicitada'
    when 'devolvido' then 'devolvido'
    else s end
$$;

-- preço e estoque de cada item do carrinho (opcionalmente travando as linhas)
create or replace function public._price_items(p_items jsonb, p_lock boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  it record;
  v record;
  v_out jsonb := '[]';
  v_unit numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Seu carrinho está vazio.';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'O pedido tem itens demais. Divida em dois pedidos.';
  end if;

  for it in
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'qty')::int)::int as qty
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop
    if it.qty is null or it.qty < 1 or it.qty > 20 then
      raise exception 'Quantidade inválida no carrinho.';
    end if;

    if p_lock then
      select pv.id, pv.stock, pv.color, pv.storage, pv.device_id, p.id as product_id, p.name, p.slug, p.price, p.active, p.images
        into v
        from public.product_variants pv join public.products p on p.id = pv.product_id
        where pv.id = it.variant_id
        for update of pv;
    else
      select pv.id, pv.stock, pv.color, pv.storage, pv.device_id, p.id as product_id, p.name, p.slug, p.price, p.active, p.images
        into v
        from public.product_variants pv join public.products p on p.id = pv.product_id
        where pv.id = it.variant_id;
    end if;

    if v.id is null or not v.active then
      raise exception 'Um item do carrinho não está mais à venda. Remova-o e tente de novo.';
    end if;
    if v.stock < it.qty then
      raise exception 'Estoque insuficiente para "%": restam % unidade(s).', v.name, v.stock;
    end if;

    v_unit := v.price + coalesce((select s.price_delta from public.product_storage s
                                  where s.product_id = v.product_id and s.label = v.storage), 0);

    v_out := v_out || jsonb_build_object(
      'variant_id', v.id,
      'product_id', v.product_id,
      'name', v.name,
      'slug', v.slug,
      'qty', it.qty,
      'unit', v_unit,
      'line_total', round(v_unit * it.qty, 2),
      'color', v.color,
      'storage', v.storage,
      'device_id', v.device_id,
      'device_label', (select case when d.brand = 'Apple' then d.name else d.brand || ' ' || d.name end
                       from public.devices d where d.id = v.device_id),
      'image', coalesce((select c.images[1] from public.product_colors c
                         where c.product_id = v.product_id and c.name = v.color and cardinality(c.images) > 0), v.images[1]),
      'categories', (select coalesce(jsonb_agg(pc.category_slug), '[]') from public.product_categories pc where pc.product_id = v.product_id),
      'stock', v.stock
    );
  end loop;
  return v_out;
end $$;

-- cupom, desconto Pix e frete sobre itens já precificados
create or replace function public._totals(p_lines jsonb, p_coupon text, p_payment text, p_delivery jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_pay jsonb := coalesce(public._setting('payments'), '{}');
  v_del jsonb := coalesce(public._setting('delivery'), '{}');
  v_code text := upper(trim(coalesce(p_coupon, '')));
  v_sub numeric := 0;
  v_elig numeric := 0;
  v_cdisc numeric := 0;
  v_cdesc text;
  v_msg text;
  v_after numeric;
  v_pix numeric := 0;
  v_ship numeric;
  v_ship_label text;
  v_city jsonb;
  c record;
begin
  select coalesce(sum((l ->> 'line_total')::numeric), 0) into v_sub from jsonb_array_elements(p_lines) l;

  if v_code <> '' then
    select * into c from public.coupons where code = v_code;
    if c.code is null or not c.active then
      v_msg := 'Cupom não encontrado.';
    elsif c.starts_at is not null and c.starts_at > now() then
      v_msg := 'Este cupom ainda não começou a valer.';
    elsif c.ends_at is not null and c.ends_at <= now() then
      v_msg := 'Este cupom expirou.';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then
      v_msg := 'Este cupom atingiu o limite de usos.';
    elsif v_sub < c.min_subtotal then
      v_msg := 'Este cupom vale para compras a partir de ' || public._brl(c.min_subtotal) || '.';
    else
      select coalesce(sum((l ->> 'line_total')::numeric), 0) into v_elig
        from jsonb_array_elements(p_lines) l
        where (c.category_slug is null or (l -> 'categories') ? c.category_slug)
          and (c.product_id is null or (l ->> 'product_id')::uuid = c.product_id);
      if v_elig <= 0 then
        v_msg := 'Nenhum item do carrinho participa deste cupom.';
      else
        v_cdisc := case when c.kind = 'percent' then round(v_elig * c.value / 100, 2) else least(c.value, v_elig) end;
        v_cdesc := c.description;
      end if;
    end if;
  end if;

  v_after := v_sub - v_cdisc;
  if p_payment = 'pix' then
    v_pix := round(v_after * coalesce((v_pay ->> 'pixDiscountPercent')::numeric, 0) / 100, 2);
  end if;

  if coalesce(p_delivery ->> 'method', 'entrega') = 'retirada' then
    v_ship := 0;
    v_ship_label := 'Retirada na loja';
  elsif coalesce(p_delivery ->> 'city', '') = '' then
    v_ship := null;
    v_ship_label := null;
  else
    select x into v_city
      from jsonb_array_elements(coalesce(v_del -> 'localCities', '[]')) x
      where lower(unaccent(x ->> 'city')) = lower(unaccent(p_delivery ->> 'city'))
        and upper(x ->> 'state') = upper(coalesce(p_delivery ->> 'state', ''))
      limit 1;
    if v_city is not null then
      if nullif(v_del ->> 'freeShippingFrom', '') is not null and v_after >= (v_del ->> 'freeShippingFrom')::numeric then
        v_ship := 0;
      else
        v_ship := coalesce((v_city ->> 'price')::numeric, 0);
      end if;
      v_ship_label := 'Entrega local' || coalesce(' – ' || nullif(v_city ->> 'days', ''), '');
    else
      v_ship := null;
      v_ship_label := coalesce(v_del ->> 'nationalLabel', 'Correios ou transportadora – valor informado no atendimento');
    end if;
  end if;

  return jsonb_build_object(
    'subtotal', v_sub,
    'coupon_code', case when v_cdisc > 0 then v_code end,
    'coupon_description', v_cdesc,
    'coupon_discount', v_cdisc,
    'coupon_message', v_msg,
    'pix_discount', v_pix,
    'shipping_cost', v_ship,
    'shipping_label', v_ship_label,
    'total', v_after - v_pix + coalesce(v_ship, 0)
  );
end $$;

-- devolve ao estoque os itens de um pedido
create or replace function public._restock(p_order uuid, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  i record;
  v_num text;
  v_coupon text;
  v_bal int;
begin
  select number, coupon_code into v_num, v_coupon from public.orders where id = p_order;
  perform set_config('techcell.skip_movement', 'on', true);
  for i in select * from public.order_items where order_id = p_order and variant_id is not null loop
    update public.product_variants set stock = stock + i.qty where id = i.variant_id returning stock into v_bal;
    insert into public.stock_movements (variant_id, product_id, delta, balance, reason, note, order_id, created_by)
    values (i.variant_id, i.product_id, i.qty, v_bal, p_reason, coalesce(p_note, '') || ' – pedido ' || v_num, p_order, auth.uid());
  end loop;
  perform set_config('techcell.skip_movement', 'off', true);
  if v_coupon is not null then
    update public.coupons set used_count = greatest(0, used_count - 1) where code = v_coupon;
  end if;
end $$;

revoke all on function public._setting(text) from public, anon, authenticated;
revoke all on function public._price_items(jsonb, boolean) from public, anon, authenticated;
revoke all on function public._totals(jsonb, text, text, jsonb) from public, anon, authenticated;
revoke all on function public._restock(uuid, text, text) from public, anon, authenticated;

-- =====================================================================
-- SITE (público)
-- =====================================================================

-- catálogo completo em uma chamada
create or replace function public.get_catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  with sold as (
    select i.product_id, sum(i.qty) as qty
    from public.order_items i join public.orders o on o.id = i.order_id
    where o.status not in ('cancelado', 'devolvido') and o.created_at > now() - interval '90 days'
    group by 1
  ), rating as (
    select product_id, round(avg(rating)::numeric, 1) as avg, count(*) as cnt
    from public.reviews where status = 'aprovada' group by 1
  ), prod as (
    select p.*, r.avg as rating_avg, r.cnt as rating_count,
           row_number() over (order by coalesce(s.qty, 0) desc, p.manual_rank asc, p.created_at desc) as rank
    from public.products p
    left join sold s on s.product_id = p.id
    left join rating r on r.product_id = p.id
    where p.active
  )
  select jsonb_build_object(
    'generated_at', now(),
    'settings', (select coalesce(jsonb_object_agg(key, value), '{}') from public.settings where is_public),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c) order by c.position, c.name), '[]') from public.categories c where c.active),
    'devices', (select coalesce(jsonb_agg(to_jsonb(d) order by d.position, d.name), '[]') from public.devices d where d.active),
    'products', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'sku', p.sku, 'slug', p.slug, 'name', p.name, 'brand', p.brand, 'model', p.model,
        'price', p.price, 'compare_at', p.compare_at, 'short', p.short, 'description', p.description,
        'highlights', p.highlights, 'specs', p.specs, 'warnings', p.warnings, 'in_box', p.in_box,
        'badges', p.badges, 'tags', p.tags, 'images', p.images, 'video_url', p.video_url,
        'compat_mode', p.compat_mode, 'compat_note', p.compat_note, 'requires_model', p.requires_model,
        'featured', p.featured, 'created_at', p.created_at, 'rank', p.rank,
        'rating', case when p.rating_count > 0 then jsonb_build_object('average', p.rating_avg, 'count', p.rating_count) end,
        'categories', (select coalesce(jsonb_agg(pc.category_slug order by pc.position, pc.category_slug), '[]')
                       from public.product_categories pc where pc.product_id = p.id),
        'devices', (select coalesce(jsonb_agg(pd.device_id), '[]') from public.product_devices pd where pd.product_id = p.id),
        'colors', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'hex', c.hex, 'images', c.images) order by c.position), '[]')
                   from public.product_colors c where c.product_id = p.id),
        'storage', (select coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'price_delta', s.price_delta) order by s.position), '[]')
                    from public.product_storage s where s.product_id = p.id),
        'variants', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'color', v.color, 'storage', v.storage,
                                                                  'device_id', v.device_id, 'stock', v.stock)), '[]')
                     from public.product_variants v where v.product_id = p.id)
      ) order by p.rank), '[]') from prod p),
    'banners', (select coalesce(jsonb_agg(to_jsonb(b) order by b.position), '[]') from public.banners b
                where b.active and (b.starts_at is null or b.starts_at <= now()) and (b.ends_at is null or b.ends_at > now())),
    'inspirations', (select coalesce(jsonb_agg(to_jsonb(i) order by i.position), '[]') from public.inspirations i where i.active)
  )
$$;

-- totais calculados no servidor (cupom, Pix, frete) sem gravar nada
create or replace function public.quote_cart(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_lines jsonb;
begin
  v_lines := public._price_items(p -> 'items', false);
  return jsonb_build_object('lines', v_lines,
    'totals', public._totals(v_lines, p ->> 'coupon', coalesce(p ->> 'payment', ''), coalesce(p -> 'delivery', '{}')));
end $$;

-- grava o pedido, reserva o estoque e devolve o número
create or replace function public.place_order(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_c jsonb := coalesce(p -> 'customer', '{}');
  v_d jsonb := coalesce(p -> 'delivery', '{}');
  v_p jsonb := coalesce(p -> 'payment', '{}');
  v_pay jsonb := coalesce(public._setting('payments'), '{}');
  v_ord jsonb := coalesce(public._setting('orders'), '{}');
  v_name text := regexp_replace(trim(coalesce(v_c ->> 'name', '')), '\s+', ' ', 'g');
  v_phone text := public._digits(v_c ->> 'phone');
  v_cpf text := public._digits(v_c ->> 'cpf');
  v_email text := nullif(lower(trim(coalesce(v_c ->> 'email', ''))), '');
  v_method text := coalesce(v_p ->> 'method', '');
  v_inst int := greatest(1, coalesce((v_p ->> 'installments')::int, 1));
  v_lines jsonb;
  v_t jsonb;
  v_id uuid;
  v_number text;
  v_recent int;
  l jsonb;
  v_bal int;
begin
  if length(v_name) < 5 or position(' ' in v_name) = 0 then raise exception 'Informe nome e sobrenome.'; end if;
  if length(v_phone) not in (10, 11) then raise exception 'Informe um WhatsApp válido com DDD.'; end if;
  if v_cpf <> '' and not public._valid_cpf(v_cpf) then raise exception 'CPF inválido. Confira os números ou deixe em branco.'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'E-mail inválido.'; end if;
  if v_method not in ('pix', 'credito', 'debito', 'dinheiro') then raise exception 'Escolha a forma de pagamento.'; end if;
  if coalesce((v_pay -> 'methods' ->> v_method)::boolean, true) = false then raise exception 'Esta forma de pagamento não está disponível.'; end if;
  if v_inst > coalesce((v_pay ->> 'maxInstallments')::int, 12) or (v_method <> 'credito' and v_inst > 1) then
    raise exception 'Número de parcelas inválido.';
  end if;
  if coalesce(v_d ->> 'method', '') not in ('entrega', 'retirada') then raise exception 'Escolha entrega ou retirada.'; end if;
  if v_d ->> 'method' = 'entrega' and (
       length(public._digits(v_d ->> 'cep')) <> 8 or coalesce(trim(v_d ->> 'street'), '') = ''
       or coalesce(trim(v_d ->> 'number'), '') = '' or coalesce(trim(v_d ->> 'district'), '') = ''
       or coalesce(trim(v_d ->> 'city'), '') = '' or length(coalesce(v_d ->> 'state', '')) <> 2) then
    raise exception 'Endereço de entrega incompleto.';
  end if;

  select count(*) into v_recent from public.orders
    where customer_phone = v_phone and created_at > now() - interval '1 hour';
  if v_recent >= coalesce((v_ord ->> 'maxPerHourPerPhone')::int, 5) then
    raise exception 'Muitos pedidos em pouco tempo com este WhatsApp. Fale com a gente direto pelo WhatsApp.';
  end if;

  v_lines := public._price_items(p -> 'items', true);
  v_t := public._totals(v_lines, p ->> 'coupon', v_method, v_d);

  if nullif(trim(coalesce(p ->> 'coupon', '')), '') is not null and (v_t ->> 'coupon_code') is null then
    raise exception '%', coalesce(v_t ->> 'coupon_message', 'Cupom inválido.');
  end if;
  if p ? 'expected_total' and abs((p ->> 'expected_total')::numeric - (v_t ->> 'total')::numeric) > 0.009 then
    raise exception 'Os valores do carrinho mudaram. Revise o resumo antes de enviar.';
  end if;

  v_number := 'TC' || nextval('public.order_number_seq');

  insert into public.orders (
    number, user_id, customer_name, customer_phone, customer_email, customer_cpf,
    delivery_method, address, shipping_label, shipping_cost,
    payment_method, installments, change_for, coupon_code,
    subtotal, coupon_discount, pix_discount, total, notes
  ) values (
    v_number, v_uid, v_name, v_phone, v_email, nullif(v_cpf, ''),
    v_d ->> 'method',
    case when v_d ->> 'method' = 'entrega' then jsonb_build_object(
      'cep', public._digits(v_d ->> 'cep'), 'street', trim(v_d ->> 'street'), 'number', trim(v_d ->> 'number'),
      'complement', nullif(trim(coalesce(v_d ->> 'complement', '')), ''), 'district', trim(v_d ->> 'district'),
      'city', trim(v_d ->> 'city'), 'state', upper(v_d ->> 'state')) end,
    v_t ->> 'shipping_label', (v_t ->> 'shipping_cost')::numeric,
    v_method, v_inst, nullif(left(trim(coalesce(v_p ->> 'change_for', '')), 40), ''), v_t ->> 'coupon_code',
    (v_t ->> 'subtotal')::numeric, (v_t ->> 'coupon_discount')::numeric, (v_t ->> 'pix_discount')::numeric,
    (v_t ->> 'total')::numeric, nullif(left(trim(coalesce(p ->> 'notes', '')), 1000), '')
  ) returning id into v_id;

  perform set_config('techcell.skip_movement', 'on', true);
  for l in select * from jsonb_array_elements(v_lines) loop
    insert into public.order_items (order_id, product_id, variant_id, slug, name, image, color, storage, device_id, device_label, unit_price, qty, line_total)
    values (v_id, (l ->> 'product_id')::uuid, (l ->> 'variant_id')::uuid, l ->> 'slug', l ->> 'name', l ->> 'image',
            l ->> 'color', l ->> 'storage', l ->> 'device_id', l ->> 'device_label',
            (l ->> 'unit')::numeric, (l ->> 'qty')::int, (l ->> 'line_total')::numeric);
    update public.product_variants set stock = stock - (l ->> 'qty')::int where id = (l ->> 'variant_id')::uuid
      returning stock into v_bal;
    insert into public.stock_movements (variant_id, product_id, delta, balance, reason, note, order_id, created_by)
    values ((l ->> 'variant_id')::uuid, (l ->> 'product_id')::uuid, -(l ->> 'qty')::int, v_bal, 'venda', 'Pedido ' || v_number, v_id, v_uid);
  end loop;
  perform set_config('techcell.skip_movement', 'off', true);

  if (v_t ->> 'coupon_code') is not null then
    update public.coupons set used_count = used_count + 1 where code = v_t ->> 'coupon_code';
  end if;

  insert into public.order_events (order_id, status, note) values (v_id, 'novo', 'Pedido enviado pelo site');

  if v_uid is not null then
    delete from public.cart_items where user_id = v_uid;
    insert into public.notifications (user_id, title, body, link)
    values (v_uid, 'Pedido ' || v_number || ' recebido',
            'Envie a mensagem no WhatsApp para confirmarmos estoque, frete e pagamento.', '/conta/pedidos/' || v_number);
  end if;

  return jsonb_build_object('id', v_id, 'number', v_number, 'lines', v_lines, 'totals', v_t, 'created_at', now());
end $$;

-- acompanhamento de pedido sem conta (número + WhatsApp usado no pedido)
create or replace function public.get_order_public(p_number text, p_phone text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'number', o.number, 'status', o.status, 'status_label', public._status_label(o.status),
    'payment_status', o.payment_status, 'created_at', o.created_at,
    'customer_first_name', split_part(o.customer_name, ' ', 1),
    'delivery_method', o.delivery_method, 'city', o.address ->> 'city', 'state', o.address ->> 'state',
    'shipping_label', o.shipping_label, 'shipping_cost', o.shipping_cost,
    'payment_method', o.payment_method, 'installments', o.installments,
    'subtotal', o.subtotal, 'coupon_discount', o.coupon_discount, 'pix_discount', o.pix_discount, 'total', o.total,
    'tracking_code', o.tracking_code, 'tracking_url', o.tracking_url,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'slug', i.slug, 'image', i.image, 'qty', i.qty,
               'unit_price', i.unit_price, 'line_total', i.line_total, 'color', i.color, 'storage', i.storage,
               'device_label', i.device_label) order by i.id), '[]') from public.order_items i where i.order_id = o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'status_label', public._status_label(e.status),
               'note', e.note, 'created_at', e.created_at) order by e.created_at), '[]')
               from public.order_events e where e.order_id = o.id and e.visible_to_customer)
  )
  from public.orders o
  where o.number = upper(trim(p_number)) and o.customer_phone = public._digits(p_phone)
    and length(public._digits(p_phone)) >= 10
$$;

-- cliente cancela pedido que ainda não foi confirmado
create or replace function public.customer_cancel_order(p_order uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o record;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  select * into o from public.orders where id = p_order and user_id = auth.uid() for update;
  if o.id is null then raise exception 'Pedido não encontrado.'; end if;
  if o.status <> 'novo' then
    raise exception 'Este pedido já foi confirmado pela loja. Abra uma solicitação de cancelamento.';
  end if;
  perform public._restock(o.id, 'cancelamento', 'Cancelado pelo cliente');
  update public.orders set status = 'cancelado', cancelled_at = now(),
    cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Cancelado pelo cliente') where id = o.id;
  insert into public.order_events (order_id, status, note, created_by)
  values (o.id, 'cancelado', 'Cancelado pelo cliente' || coalesce(': ' || nullif(trim(p_reason), ''), ''), auth.uid());
end $$;

-- solicitação de cancelamento, troca, devolução ou suporte
create or replace function public.create_order_request(p_order uuid, p_kind text, p_message text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_open int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_kind not in ('cancelamento', 'devolucao', 'troca', 'suporte') then raise exception 'Tipo de solicitação inválido.'; end if;
  if length(trim(coalesce(p_message, ''))) < 3 then raise exception 'Descreva o que aconteceu.'; end if;
  if p_order is not null and not exists (select 1 from public.orders where id = p_order and user_id = auth.uid()) then
    raise exception 'Pedido não encontrado.';
  end if;
  select count(*) into v_open from public.order_requests where user_id = auth.uid() and status in ('aberta', 'em_andamento');
  if v_open >= 5 then raise exception 'Você já tem 5 solicitações abertas. Aguarde nossa resposta.'; end if;

  insert into public.order_requests (order_id, user_id, kind, message)
  values (p_order, auth.uid(), p_kind, left(trim(p_message), 2000)) returning id into v_id;

  if p_order is not null then
    insert into public.order_events (order_id, status, note, created_by)
    select p_order, o.status, 'Solicitação de ' || p_kind || ' aberta pelo cliente', auth.uid()
    from public.orders o where o.id = p_order;
    if p_kind = 'devolucao' then
      update public.orders set status = 'devolucao_solicitada'
      where id = p_order and status in ('entregue', 'enviado');
    end if;
  end if;
  return v_id;
end $$;

-- avaliação (passa por moderação)
create or replace function public.submit_review(p_product uuid, p_rating int, p_title text, p_body text, p_photos text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_author text;
  v_verified boolean;
  v_photo text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para avaliar.'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Escolha de 1 a 5 estrelas.'; end if;
  if not exists (select 1 from public.products where id = p_product and active) then raise exception 'Produto não encontrado.'; end if;
  if coalesce(cardinality(p_photos), 0) > 4 then raise exception 'Envie no máximo 4 fotos.'; end if;
  foreach v_photo in array coalesce(p_photos, '{}') loop
    if position('/storage/v1/object/public/media/reviews/' || auth.uid()::text || '/' in v_photo) = 0 then
      raise exception 'Foto inválida.';
    end if;
  end loop;

  select full_name into v_name from public.profiles where id = auth.uid();
  v_author := coalesce(nullif(split_part(trim(v_name), ' ', 1), ''), 'Cliente');
  if nullif(split_part(trim(v_name), ' ', 2), '') is not null then
    v_author := v_author || ' ' || left(split_part(trim(v_name), ' ', 2), 1) || '.';
  end if;

  v_verified := exists (
    select 1 from public.order_items i join public.orders o on o.id = i.order_id
    where o.user_id = auth.uid() and i.product_id = p_product and o.status in ('pago', 'separacao', 'enviado', 'entregue')
  );

  insert into public.reviews (product_id, user_id, author_name, rating, title, body, photos, verified)
  values (p_product, auth.uid(), v_author, p_rating, nullif(left(trim(coalesce(p_title, '')), 120), ''),
          nullif(left(trim(coalesce(p_body, '')), 3000), ''), coalesce(p_photos, '{}'), v_verified)
  on conflict (product_id, user_id) do update set
    rating = excluded.rating, title = excluded.title, body = excluded.body, photos = excluded.photos,
    verified = excluded.verified, status = 'pendente', reply = null, created_at = now(),
    moderated_by = null, moderated_at = null;
end $$;

-- newsletter com consentimento
create or replace function public.subscribe_newsletter(p_email text, p_name text, p_source text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if trim(coalesce(p_email, '')) !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    raise exception 'Digite um e-mail válido.';
  end if;
  insert into public.newsletter_subscribers (email, name, consent_text, source)
  values (lower(trim(p_email)), nullif(left(trim(coalesce(p_name, '')), 80), ''),
          'Aceito receber novidades e ofertas da Techcell por e-mail e sei que posso cancelar quando quiser.',
          left(coalesce(p_source, 'site'), 40))
  on conflict (email) do update set unsubscribed_at = null, consent_at = now(),
    consent_text = excluded.consent_text, name = coalesce(excluded.name, public.newsletter_subscribers.name);
  return true;
end $$;

create or replace function public.unsubscribe_newsletter(p_email text)
returns boolean language sql security definer set search_path = public as $$
  update public.newsletter_subscribers set unsubscribed_at = now() where email = lower(trim(p_email)) and unsubscribed_at is null;
  select true;
$$;

-- "avise-me quando chegar"
create or replace function public.create_stock_alert(p_product uuid, p_variant uuid, p_name text, p_phone text, p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(public._digits(p_phone), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_today int;
begin
  if auth.uid() is null and v_phone is null and v_email is null then raise exception 'Informe WhatsApp ou e-mail.'; end if;
  if v_phone is not null and length(v_phone) not in (10, 11) then raise exception 'WhatsApp inválido.'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'E-mail inválido.'; end if;
  if not exists (select 1 from public.products where id = p_product and active) then raise exception 'Produto não encontrado.'; end if;
  if p_variant is not null and not exists (select 1 from public.product_variants where id = p_variant and product_id = p_product) then
    raise exception 'Opção não encontrada.';
  end if;

  if exists (select 1 from public.stock_alerts a
             where a.product_id = p_product and a.variant_id is not distinct from p_variant and a.available_at is null
               and (a.user_id = auth.uid() or a.phone = v_phone or a.email = v_email)) then
    return true;
  end if;

  select count(*) into v_today from public.stock_alerts
    where created_at > now() - interval '1 day' and (user_id = auth.uid() or phone = v_phone or email = v_email);
  if v_today >= 20 then raise exception 'Limite diário de avisos atingido.'; end if;

  insert into public.stock_alerts (product_id, variant_id, user_id, name, phone, email)
  values (p_product, p_variant, auth.uid(), nullif(left(trim(coalesce(p_name, '')), 80), ''), v_phone, v_email);
  return true;
end $$;

-- avisa quem pediu quando o estoque volta
create or replace function public.on_stock_back()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.stock = 0 and new.stock > 0 then
    with upd as (
      update public.stock_alerts set available_at = now()
      where available_at is null and product_id = new.product_id and (variant_id is null or variant_id = new.id)
      returning user_id
    )
    insert into public.notifications (user_id, title, body, link)
    select distinct u.user_id, 'Chegou: ' || p.name, 'O produto que você pediu para ser avisado voltou ao estoque.', '/produto/' || p.slug
    from upd u join public.products p on p.id = new.product_id
    where u.user_id is not null;
  end if;
  return new;
end $$;
create trigger product_variants_back_in_stock after update of stock on public.product_variants
  for each row execute function public.on_stock_back();

-- primeiro administrador: código de uso único
create or replace function public.claim_admin(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro.'; end if;
  select value ->> 'code' into v_code from public.settings where key = 'admin_claim';
  if v_code is null then raise exception 'Este código já foi usado.'; end if;
  if exists (select 1 from public.profiles where role = 'admin') then raise exception 'A loja já tem um administrador.'; end if;
  if p_code is distinct from v_code then raise exception 'Código incorreto.'; end if;
  update public.profiles set role = 'admin' where id = auth.uid();
  delete from public.settings where key = 'admin_claim';
  perform public.write_audit('claim_admin', 'profiles', auth.uid()::text, null);
  return true;
end $$;

-- =====================================================================
-- PAINEL (equipe)
-- =====================================================================

create or replace function public.admin_update_order(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o record;
  v_new text;
  v_pay text;
  v_ship numeric;
  v_note text := nullif(trim(coalesce(p ->> 'note', '')), '');
  v_track_changed boolean;
begin
  if not public.is_staff() then raise exception 'Sem permissão.'; end if;
  select * into o from public.orders where id = p_id for update;
  if o.id is null then raise exception 'Pedido não encontrado.'; end if;

  v_new := coalesce(nullif(p ->> 'status', ''), o.status);
  v_pay := coalesce(nullif(p ->> 'payment_status', ''), o.payment_status);
  if v_new = 'pago' then v_pay := 'pago'; end if;
  if v_new not in ('novo', 'confirmado', 'pago', 'separacao', 'enviado', 'entregue', 'cancelado', 'devolucao_solicitada', 'devolvido') then
    raise exception 'Status inválido.';
  end if;
  if o.status in ('cancelado', 'devolvido') and v_new <> o.status then
    raise exception 'Pedido cancelado ou devolvido não pode ser reaberto. Crie um pedido novo.';
  end if;

  if v_new = 'cancelado' and o.status <> 'cancelado' then
    perform public._restock(o.id, 'cancelamento', coalesce(v_note, 'Cancelado pela loja'));
  elsif v_new = 'devolvido' and o.status <> 'devolvido' then
    perform public._restock(o.id, 'devolucao', 'Produto devolvido');
  end if;

  v_ship := case when p ? 'shipping_cost' then nullif(p ->> 'shipping_cost', '')::numeric else o.shipping_cost end;
  v_track_changed := (p ? 'tracking_code') and nullif(trim(p ->> 'tracking_code'), '') is distinct from o.tracking_code;

  update public.orders set
    status = v_new,
    payment_status = v_pay,
    tracking_code = case when p ? 'tracking_code' then nullif(trim(p ->> 'tracking_code'), '') else tracking_code end,
    tracking_url = case when p ? 'tracking_url' then nullif(trim(p ->> 'tracking_url'), '') else tracking_url end,
    shipping_cost = v_ship,
    shipping_label = coalesce(nullif(trim(coalesce(p ->> 'shipping_label', '')), ''), shipping_label),
    total = subtotal - coupon_discount - pix_discount + coalesce(v_ship, 0),
    confirmed_at = case when v_new = 'confirmado' and confirmed_at is null then now() else confirmed_at end,
    paid_at = case when v_pay = 'pago' and paid_at is null then now() else paid_at end,
    shipped_at = case when v_new = 'enviado' and shipped_at is null then now() else shipped_at end,
    delivered_at = case when v_new = 'entregue' and delivered_at is null then now() else delivered_at end,
    cancelled_at = case when v_new = 'cancelado' and cancelled_at is null then now() else cancelled_at end,
    cancel_reason = case when v_new = 'cancelado' and o.status <> 'cancelado' then coalesce(v_note, 'Cancelado pela loja') else cancel_reason end
  where id = o.id;

  if v_new <> o.status or v_pay <> o.payment_status or v_note is not null or v_track_changed then
    insert into public.order_events (order_id, status, note, visible_to_customer, created_by)
    values (o.id, v_new,
            coalesce(v_note, case when v_pay <> o.payment_status then 'Pagamento: ' || v_pay
                                  when v_track_changed then 'Código de rastreio: ' || coalesce(nullif(trim(p ->> 'tracking_code'), ''), 'removido') end),
            coalesce((p ->> 'visible')::boolean, true), auth.uid());
  end if;

  if o.user_id is not null and (v_new <> o.status or v_track_changed) then
    insert into public.notifications (user_id, title, body, link)
    values (o.user_id, 'Pedido ' || o.number || ': ' || public._status_label(v_new),
            coalesce(v_note, case when v_track_changed then 'Código de rastreio disponível.' end),
            '/conta/pedidos/' || o.number);
  end if;

  perform public.write_audit('update_order', 'orders', o.number,
    jsonb_build_object('status', jsonb_build_array(o.status, v_new), 'payment', jsonb_build_array(o.payment_status, v_pay)));
  return (select to_jsonb(x) from public.orders x where x.id = o.id);
end $$;

create or replace function public.admin_adjust_stock(p_variant uuid, p_delta int, p_reason text, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v record;
  v_bal int;
begin
  if not public.is_manager() then raise exception 'Sem permissão.'; end if;
  if p_reason not in ('entrada', 'saida', 'ajuste', 'devolucao') then raise exception 'Motivo inválido.'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'Informe a quantidade.'; end if;
  select * into v from public.product_variants where id = p_variant for update;
  if v.id is null then raise exception 'Variação não encontrada.'; end if;
  if v.stock + p_delta < 0 then raise exception 'O estoque não pode ficar negativo (atual: %).', v.stock; end if;
  perform set_config('techcell.skip_movement', 'on', true);
  update public.product_variants set stock = stock + p_delta where id = p_variant returning stock into v_bal;
  perform set_config('techcell.skip_movement', 'off', true);
  insert into public.stock_movements (variant_id, product_id, delta, balance, reason, note, created_by)
  values (p_variant, v.product_id, p_delta, v_bal, p_reason, nullif(trim(coalesce(p_note, '')), ''), auth.uid());
  return v_bal;
end $$;

-- salva o produto inteiro (dados, categorias, compatibilidade, cores, armazenamento e variações)
create or replace function public.admin_save_product(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_colors text[];
  v_storage text[];
  v_devices text[];
  v_keep uuid[] := '{}';
  v_color text;
  v_sto text;
  v_dev text;
  v_var record;
  v_given jsonb;
  v_stock int;
  v_new_id uuid;
begin
  if not public.is_manager() then raise exception 'Sem permissão.'; end if;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Informe o nome do produto.'; end if;
  if coalesce(p ->> 'slug', '') !~ '^[a-z0-9-]+$' then raise exception 'Endereço (slug) inválido: use letras minúsculas, números e hífen.'; end if;
  if (p ->> 'price') is null or (p ->> 'price')::numeric < 0 then raise exception 'Informe o preço.'; end if;
  if exists (select 1 from public.products where slug = p ->> 'slug' and id is distinct from v_id) then
    raise exception 'Já existe um produto com o endereço "%".', p ->> 'slug';
  end if;

  if v_id is null then
    insert into public.products (slug, name, price) values (p ->> 'slug', trim(p ->> 'name'), (p ->> 'price')::numeric)
    returning id into v_id;
  end if;

  update public.products set
    slug = p ->> 'slug',
    name = trim(p ->> 'name'),
    sku = nullif(trim(coalesce(p ->> 'sku', '')), ''),
    brand = nullif(trim(coalesce(p ->> 'brand', '')), ''),
    model = nullif(trim(coalesce(p ->> 'model', '')), ''),
    price = (p ->> 'price')::numeric,
    compare_at = nullif(p ->> 'compare_at', '')::numeric,
    short = nullif(trim(coalesce(p ->> 'short', '')), ''),
    description = nullif(trim(coalesce(p ->> 'description', '')), ''),
    highlights = coalesce(array(select jsonb_array_elements_text(p -> 'highlights')), '{}'),
    specs = coalesce(p -> 'specs', '[]'),
    warnings = coalesce(array(select jsonb_array_elements_text(p -> 'warnings')), '{}'),
    in_box = coalesce(array(select jsonb_array_elements_text(p -> 'in_box')), '{}'),
    badges = coalesce(array(select jsonb_array_elements_text(p -> 'badges')), '{}'),
    tags = coalesce(array(select jsonb_array_elements_text(p -> 'tags')), '{}'),
    images = coalesce(array(select jsonb_array_elements_text(p -> 'images')), '{}'),
    video_url = nullif(trim(coalesce(p ->> 'video_url', '')), ''),
    compat_mode = coalesce(nullif(p ->> 'compat_mode', ''), 'universal'),
    compat_note = nullif(trim(coalesce(p ->> 'compat_note', '')), ''),
    requires_model = coalesce((p ->> 'requires_model')::boolean, false),
    featured = coalesce((p ->> 'featured')::boolean, false),
    active = coalesce((p ->> 'active')::boolean, true),
    manual_rank = coalesce((p ->> 'manual_rank')::int, 100)
  where id = v_id;

  delete from public.product_categories where product_id = v_id;
  insert into public.product_categories (product_id, category_slug, position)
  select v_id, x.value, x.ordinality - 1 from jsonb_array_elements_text(coalesce(p -> 'categories', '[]')) with ordinality x;

  delete from public.product_devices where product_id = v_id;
  insert into public.product_devices (product_id, device_id)
  select distinct v_id, x from jsonb_array_elements_text(coalesce(p -> 'devices', '[]')) x;

  delete from public.product_colors where product_id = v_id;
  insert into public.product_colors (product_id, name, hex, images, position)
  select v_id, trim(x.value ->> 'name'), coalesce(nullif(x.value ->> 'hex', ''), '#888888'),
         coalesce(array(select jsonb_array_elements_text(x.value -> 'images')), '{}'), x.ordinality - 1
  from jsonb_array_elements(coalesce(p -> 'colors', '[]')) with ordinality x
  where trim(coalesce(x.value ->> 'name', '')) <> '';

  delete from public.product_storage where product_id = v_id;
  insert into public.product_storage (product_id, label, price_delta, position)
  select v_id, trim(x.value ->> 'label'), coalesce((x.value ->> 'price_delta')::numeric, 0), x.ordinality - 1
  from jsonb_array_elements(coalesce(p -> 'storage', '[]')) with ordinality x
  where trim(coalesce(x.value ->> 'label', '')) <> '';

  -- combinações de variação
  select coalesce(array_agg(name order by position), '{}') into v_colors from public.product_colors where product_id = v_id;
  select coalesce(array_agg(label order by position), '{}') into v_storage from public.product_storage where product_id = v_id;
  if coalesce((p ->> 'requires_model')::boolean, false) and coalesce(p ->> 'compat_mode', '') = 'devices' then
    select coalesce(array_agg(device_id order by device_id), '{}') into v_devices from public.product_devices where product_id = v_id;
  else
    v_devices := '{}';
  end if;
  if cardinality(v_colors) = 0 then v_colors := array[null::text]; end if;
  if cardinality(v_storage) = 0 then v_storage := array[null::text]; end if;
  if cardinality(v_devices) = 0 then v_devices := array[null::text]; end if;

  foreach v_color in array v_colors loop
    foreach v_sto in array v_storage loop
      foreach v_dev in array v_devices loop
        select x into v_given from jsonb_array_elements(coalesce(p -> 'variants', '[]')) x
          where (x ->> 'color') is not distinct from v_color
            and (x ->> 'storage') is not distinct from v_sto
            and (x ->> 'device_id') is not distinct from v_dev
          limit 1;
        select * into v_var from public.product_variants
          where product_id = v_id and color is not distinct from v_color
            and storage is not distinct from v_sto and device_id is not distinct from v_dev;
        if v_var.id is not null then
          update public.product_variants set
            stock = coalesce((v_given ->> 'stock')::int, stock),
            sku = case when v_given ? 'sku' then nullif(v_given ->> 'sku', '') else sku end,
            low_stock_threshold = coalesce((v_given ->> 'low_stock_threshold')::int, low_stock_threshold)
          where id = v_var.id;
          v_keep := v_keep || v_var.id;
        else
          v_stock := greatest(0, coalesce((v_given ->> 'stock')::int, 0));
          insert into public.product_variants (product_id, color, storage, device_id, stock, sku, low_stock_threshold)
          values (v_id, v_color, v_sto, v_dev, v_stock, nullif(v_given ->> 'sku', ''),
                  coalesce((v_given ->> 'low_stock_threshold')::int, 3))
          returning id into v_new_id;
          v_keep := v_keep || v_new_id;
          if v_stock > 0 then
            insert into public.stock_movements (variant_id, product_id, delta, balance, reason, note, created_by)
            values (v_new_id, v_id, v_stock, v_stock, 'entrada', 'Estoque inicial da variação', auth.uid());
          end if;
        end if;
        v_given := null;
      end loop;
    end loop;
  end loop;

  delete from public.product_variants where product_id = v_id and not (id = any (v_keep));
  return v_id;
end $$;

create or replace function public.admin_dashboard(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_start timestamptz := (p_from::timestamp at time zone 'America/Sao_Paulo');
  v_end timestamptz := ((p_to + 1)::timestamp at time zone 'America/Sao_Paulo');
  v_expire int := coalesce((public._setting('orders') ->> 'expireHours')::int, 72);
  v_out jsonb;
begin
  if not public.is_staff() then raise exception 'Sem permissão.'; end if;
  with o as (select * from public.orders where created_at >= v_start and created_at < v_end)
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'orders', (select count(*) from o),
    'orders_valid', (select count(*) from o where status not in ('cancelado', 'devolvido')),
    'gross', (select coalesce(sum(total), 0) from o where status not in ('cancelado', 'devolvido')),
    'revenue', (select coalesce(sum(total), 0) from o where payment_status = 'pago' and status not in ('cancelado', 'devolvido')),
    'avg_ticket', (select coalesce(round(avg(total), 2), 0) from o where status not in ('cancelado', 'devolvido')),
    'pending', (select count(*) from o where status in ('novo', 'confirmado', 'pago', 'separacao')),
    'completed', (select count(*) from o where status = 'entregue'),
    'cancelled', (select count(*) from o where status = 'cancelado'),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o group by status) s),
    'by_payment', (select coalesce(jsonb_object_agg(payment_method, n), '{}') from (select payment_method, count(*) n from o where status <> 'cancelado' group by 1) s),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
                  'orders', (select count(*) from o where (o.created_at at time zone 'America/Sao_Paulo')::date = d::date),
                  'gross', (select coalesce(sum(total), 0) from o where (o.created_at at time zone 'America/Sao_Paulo')::date = d::date and status not in ('cancelado', 'devolvido'))
                ) order by d), '[]')
               from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d),
    'top_products', (select coalesce(jsonb_agg(t order by t.qty desc), '[]') from (
        select i.product_id, max(i.name) as name, max(i.slug) as slug, sum(i.qty) as qty, sum(i.line_total) as revenue
        from public.order_items i join o on o.id = i.order_id
        where o.status not in ('cancelado', 'devolvido')
        group by i.product_id order by sum(i.qty) desc limit 10) t),
    'coupons', (select coalesce(jsonb_agg(t), '[]') from (
        select coupon_code as code, count(*) as uses, sum(coupon_discount) as discount
        from o where coupon_code is not null and status <> 'cancelado' group by coupon_code order by count(*) desc) t),
    'customers_total', (select count(*) from public.profiles where role = 'customer'),
    'customers_new', (select count(*) from public.profiles where role = 'customer' and created_at >= v_start and created_at < v_end),
    'low_stock', (select coalesce(jsonb_agg(t), '[]') from (
        select v.id, v.product_id, p.name, p.slug, v.color, v.storage, v.device_id, v.stock, v.low_stock_threshold
        from public.product_variants v join public.products p on p.id = v.product_id
        where p.active and v.stock <= v.low_stock_threshold
        order by v.stock asc, p.name limit 30) t),
    'out_of_stock_products', (select count(*) from public.products p where p.active and not exists (
        select 1 from public.product_variants v where v.product_id = p.id and v.stock > 0)),
    'stale_orders', (select count(*) from public.orders where status = 'novo' and created_at < now() - make_interval(hours => v_expire)),
    'open_requests', (select count(*) from public.order_requests where status in ('aberta', 'em_andamento')),
    'pending_reviews', (select count(*) from public.reviews where status = 'pendente'),
    'stock_alerts_ready', (select count(*) from public.stock_alerts where available_at is not null and notified_at is null),
    'newsletter', (select count(*) from public.newsletter_subscribers where unsubscribed_at is null)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_customers(p_search text)
returns jsonb language sql stable security definer set search_path = public as $$
  with reg as (
    select p.id::text as key, p.id as user_id,
      coalesce(p.full_name, (select o.customer_name from public.orders o where o.user_id = p.id order by o.created_at desc limit 1)) as name,
      p.email::text as email,
      coalesce(p.phone, (select o.customer_phone from public.orders o where o.user_id = p.id order by o.created_at desc limit 1)) as phone,
      (select count(*) from public.orders o where o.user_id = p.id and o.status not in ('cancelado', 'devolvido')) as orders,
      (select coalesce(sum(o.total), 0) from public.orders o where o.user_id = p.id and o.status not in ('cancelado', 'devolvido')) as spent,
      (select max(o.created_at) from public.orders o where o.user_id = p.id) as last_order,
      p.created_at as registered_at, p.marketing_opt_in, true as registered
    from public.profiles p where p.role = 'customer'
  ), guest as (
    select 'tel:' || o.customer_phone as key, null::uuid as user_id,
      (array_agg(o.customer_name order by o.created_at desc))[1] as name,
      (array_agg(o.customer_email order by o.created_at desc))[1] as email,
      o.customer_phone as phone,
      count(*) filter (where o.status not in ('cancelado', 'devolvido')) as orders,
      coalesce(sum(o.total) filter (where o.status not in ('cancelado', 'devolvido')), 0) as spent,
      max(o.created_at) as last_order, null::timestamptz as registered_at, false as marketing_opt_in, false as registered
    from public.orders o where o.user_id is null group by o.customer_phone
  ), alls as (select * from reg union all select * from guest)
  select case when public.is_staff() then
    (select coalesce(jsonb_agg(to_jsonb(a) order by a.last_order desc nulls last, a.registered_at desc nulls last), '[]')
     from (select * from alls x
           where coalesce(trim(p_search), '') = ''
              or x.name ilike '%' || trim(p_search) || '%'
              or x.email ilike '%' || trim(p_search) || '%'
              or (public._digits(p_search) <> '' and x.phone like '%' || public._digits(p_search) || '%')
           limit 500) a)
  else null end
$$;

create or replace function public.admin_abandoned_carts()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_staff() then (
    select coalesce(jsonb_agg(t order by t.updated_at desc), '[]') from (
      select c.user_id, pr.full_name as name, pr.email::text as email, pr.phone, pr.marketing_opt_in,
        max(c.updated_at) as updated_at, sum(c.qty) as items,
        sum(c.qty * (p.price + coalesce(s.price_delta, 0))) as value,
        jsonb_agg(jsonb_build_object('name', p.name, 'qty', c.qty, 'slug', p.slug)) as lines
      from public.cart_items c
      join public.product_variants v on v.id = c.variant_id
      join public.products p on p.id = v.product_id
      left join public.product_storage s on s.product_id = p.id and s.label = v.storage
      join public.profiles pr on pr.id = c.user_id
      group by c.user_id, pr.full_name, pr.email, pr.phone, pr.marketing_opt_in
      having max(c.updated_at) < now() - interval '2 hours'
         and not exists (select 1 from public.orders o where o.user_id = c.user_id and o.created_at > max(c.updated_at))
    ) t)
  else null end
$$;

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Só administradores alteram permissões.'; end if;
  if p_role not in ('customer', 'atendente', 'gerente', 'admin') then raise exception 'Perfil inválido.'; end if;
  if p_role <> 'admin' and exists (select 1 from public.profiles where id = p_user and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'A loja precisa de pelo menos um administrador.';
  end if;
  update public.profiles set role = p_role where id = p_user;
  if not found then raise exception 'Usuário não encontrado.'; end if;
  perform public.write_audit('set_role', 'profiles', p_user::text, jsonb_build_object('role', p_role));
end $$;

-- cancela pedidos que ficaram sem confirmação (libera o estoque)
create or replace function public.expire_stale_orders()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_hours int := coalesce((public._setting('orders') ->> 'expireHours')::int, 72);
  o record;
  n int := 0;
begin
  if auth.uid() is not null and not public.is_staff() then raise exception 'Sem permissão.'; end if;
  for o in select id from public.orders where status = 'novo' and created_at < now() - make_interval(hours => v_hours) for update skip locked loop
    perform public._restock(o.id, 'cancelamento', 'Sem confirmação no prazo');
    update public.orders set status = 'cancelado', cancelled_at = now(),
      cancel_reason = 'Cancelado automaticamente: sem confirmação em ' || v_hours || ' horas' where id = o.id;
    insert into public.order_events (order_id, status, note)
    values (o.id, 'cancelado', 'Cancelado automaticamente: sem confirmação em ' || v_hours || ' horas');
    n := n + 1;
  end loop;
  return n;
end $$;

grant execute on function public.get_catalog() to anon, authenticated;
grant execute on function public.quote_cart(jsonb) to anon, authenticated;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.get_order_public(text, text) to anon, authenticated;
grant execute on function public.subscribe_newsletter(text, text, text) to anon, authenticated;
grant execute on function public.unsubscribe_newsletter(text) to anon, authenticated;
grant execute on function public.create_stock_alert(uuid, uuid, text, text, text) to anon, authenticated;

-- cancela automaticamente pedidos sem confirmação (de hora em hora)
create extension if not exists pg_cron;
select cron.schedule('techcell-expirar-pedidos', '17 * * * *', $$select public.expire_stale_orders()$$);

-- =====================================================================
-- TECHCELL – endurecimento (aplicado depois do relatório de segurança)
-- =====================================================================

-- funções auxiliares com search_path fixo
alter function public._digits(text) set search_path = public;
alter function public._brl(numeric) set search_path = public;
alter function public._valid_cpf(text) set search_path = public;
alter function public._status_label(text) set search_path = public;

-- funções de gatilho e internas: ninguém chama pela API
revoke execute on function public.audit_trigger() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
revoke execute on function public.log_stock_change() from public, anon, authenticated;
revoke execute on function public.on_stock_back() from public, anon, authenticated;
revoke execute on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

-- funções que exigem login: fora do alcance de visitantes anônimos
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_abandoned_carts()',
    'public.admin_adjust_stock(uuid, integer, text, text)',
    'public.admin_customers(text)',
    'public.admin_dashboard(date, date)',
    'public.admin_save_product(jsonb)',
    'public.admin_set_role(uuid, text)',
    'public.admin_update_order(uuid, jsonb)',
    'public.expire_stale_orders()',
    'public.claim_admin(text)',
    'public.create_order_request(uuid, text, text)',
    'public.customer_cancel_order(uuid, text)',
    'public.submit_review(uuid, integer, text, text, text[])'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- código de ativação do primeiro administrador gerado no banco (nunca versionado)
update public.settings
   set value = jsonb_build_object('code', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)))
 where key = 'admin_claim';

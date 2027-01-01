-- Paystack checkout.
--
-- Flow:
--   1. place-order (Edge Function) checks the buyer's JWT, then calls
--      create_checkout_order(), which reads prices and stock from the
--      database (never from the browser), creates an unpaid order with its
--      items, and returns it. The function then starts a Paystack payment
--      and stores the reference and the amount charged on the order.
--   2. Paystack tells us about the payment through paystack-webhook, and the
--      buyer's browser asks verify-payment when it returns. Both re-check the
--      payment with Paystack's API and then call mark_order_paid(), which is
--      safe to call more than once.
--   3. mark_order_paid() marks the order paid, holds the seller's money
--      (wallet sale, status pending until the buyer confirms delivery),
--      reduces stock, clears those items from the cart and notifies the seller.
--
-- Both functions are for the server only: callable by service_role, not by
-- signed-in users or visitors.
--
-- Prices stay in GBP. Paystack may charge in another currency (NGN for now);
-- the order records what was actually charged: charge_currency, charge_amount
-- in the lowest unit (kobo, cents, pence) and the fx_rate used.

alter table public.orders
  add column if not exists payment_reference text,
  add column if not exists charge_currency text,
  add column if not exists charge_amount bigint,
  add column if not exists fx_rate numeric(18,6),
  add column if not exists paystack_transaction_id bigint,
  add column if not exists paid_at timestamptz;

create unique index if not exists orders_payment_reference_key
  on public.orders (payment_reference)
  where payment_reference is not null;

-- ---------------------------------------------------------------------------
-- create_checkout_order: one unpaid order for one store's items in the cart.
-- Raises a short code the Edge Function turns into a message:
--   buyer_only, store_unavailable, empty_cart, unavailable, invalid_delivery
-- ---------------------------------------------------------------------------
create or replace function public.create_checkout_order(
  p_buyer uuid,
  p_store uuid,
  p_email text,
  p_delivery jsonb,
  p_escrow_rate numeric
)
returns public.orders
language plpgsql
set search_path to 'public'
as $$
declare
  v_order public.orders;
  v_store public.stores;
  v_subtotal numeric(14,2);
  v_escrow numeric(14,2);
  v_name text := btrim(coalesce(p_delivery->>'fullName', ''));
  v_phone text := btrim(coalesce(p_delivery->>'phone', ''));
  v_line1 text := btrim(coalesce(p_delivery->>'line1', ''));
  v_line2 text := btrim(coalesce(p_delivery->>'line2', ''));
  v_city text := btrim(coalesce(p_delivery->>'city', ''));
  v_region text := btrim(coalesce(p_delivery->>'region', ''));
  v_postcode text := btrim(coalesce(p_delivery->>'postcode', ''));
  v_notes text := btrim(coalesce(p_delivery->>'notes', ''));
  v_country text := upper(btrim(coalesce(p_delivery->>'country', '')));
begin
  if p_escrow_rate is null or p_escrow_rate < 0 or p_escrow_rate > 0.5 then
    raise exception 'invalid_escrow_rate';
  end if;

  if not exists (select 1 from public.profiles where id = p_buyer and role = 'buyer') then
    raise exception 'buyer_only';
  end if;

  select * into v_store from public.stores where id = p_store;
  if not found or not v_store.is_active or v_store.owner_id = p_buyer
     or not public.is_user_verified(v_store.owner_id) then
    raise exception 'store_unavailable';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120
     or v_phone !~ '^\+?[0-9 ()-]{7,20}$'
     or v_line1 = '' or v_city = ''
     or v_country not in ('GB', 'NG')
     or (v_country = 'NG' and v_region = '')
     or (v_country = 'GB' and v_postcode !~* '^[A-Z]{1,2}[0-9][A-Z0-9]? *[0-9][A-Z]{2}$')
     or char_length(v_notes) > 500
     or char_length(v_line1 || v_line2 || v_city || v_region || v_postcode) > 400 then
    raise exception 'invalid_delivery';
  end if;

  -- Lock this buyer's products for the store while we read them.
  perform 1
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
   where ci.user_id = p_buyer and p.store_id = p_store
     for update of p;

  if not found then raise exception 'empty_cart'; end if;

  -- Every product must be on sale with enough stock for all its cart lines.
  if exists (
    select 1
      from public.cart_items ci
      join public.products p on p.id = ci.product_id
     where ci.user_id = p_buyer and p.store_id = p_store
     group by p.id, p.status, p.stock, p.price
    having p.status <> 'active' or p.price <= 0 or p.stock < sum(ci.quantity)
  ) then
    raise exception 'unavailable';
  end if;

  select sum(p.price * ci.quantity)
    into v_subtotal
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
   where ci.user_id = p_buyer and p.store_id = p_store;

  v_escrow := round(v_subtotal * p_escrow_rate, 2);

  insert into public.orders (
    buyer_id, store_id, currency, subtotal, escrow_fee, delivery_fee, total,
    status, payment_status,
    customer_name, customer_email, customer_phone, delivery_method,
    ship_street, ship_area, ship_city, ship_country, ship_postcode, delivery_notes
  ) values (
    p_buyer, p_store, 'GBP', v_subtotal, v_escrow, 0, v_subtotal + v_escrow,
    'pending', 'unpaid',
    v_name, nullif(btrim(coalesce(p_email, '')), ''), v_phone, 'Arranged with the seller',
    concat_ws(', ', v_line1, nullif(v_line2, '')),
    nullif(v_region, ''),
    v_city,
    case v_country when 'GB' then 'United Kingdom' else 'Nigeria' end,
    nullif(upper(regexp_replace(v_postcode, '\s+', ' ', 'g')), ''),
    nullif(v_notes, '')
  )
  returning * into v_order;

  insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, image_url, selected_variations)
  select v_order.id, p.id, p.name, ci.quantity, p.price,
         (select pi.url from public.product_images pi where pi.product_id = p.id order by pi.position limit 1),
         ci.selected_variations
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
   where ci.user_id = p_buyer and p.store_id = p_store
   order by ci.created_at;

  insert into public.order_events (order_id, event) values (v_order.id, 'placed');

  return v_order;
end $$;

-- ---------------------------------------------------------------------------
-- mark_order_paid: called after Paystack's API confirms a successful payment.
-- Returns 'paid', 'already_paid', 'not_found' or 'mismatch' (amount or
-- currency differs from what we asked Paystack to charge: the order stays
-- unpaid and needs a person to look at it).
-- ---------------------------------------------------------------------------
create or replace function public.mark_order_paid(
  p_reference text,
  p_amount bigint,
  p_currency text,
  p_transaction_id bigint
)
returns text
language plpgsql
set search_path to 'public'
as $$
declare
  v_order public.orders;
  v_seller uuid;
  v_units integer;
begin
  select * into v_order from public.orders where payment_reference = p_reference for update;
  if not found then return 'not_found'; end if;
  if v_order.payment_status <> 'unpaid' then return 'already_paid'; end if;

  if v_order.charge_amount is distinct from p_amount
     or upper(v_order.charge_currency) is distinct from upper(p_currency) then
    return 'mismatch';
  end if;

  update public.orders
     set payment_status = 'paid',
         paid_at = now(),
         paystack_transaction_id = p_transaction_id
   where id = v_order.id;

  insert into public.order_events (order_id, event) values (v_order.id, 'paid');

  -- Held in escrow until the buyer confirms delivery (buyer_confirm_delivery).
  insert into public.wallet_transactions (store_id, type, amount, currency, status, order_id)
  values (v_order.store_id, 'sale', v_order.subtotal, v_order.currency, 'pending', v_order.id);

  update public.products p
     set stock = greatest(p.stock - oi.qty, 0)
    from (select product_id, sum(quantity) as qty
            from public.order_items
           where order_id = v_order.id and product_id is not null
           group by product_id) oi
   where p.id = oi.product_id;

  delete from public.cart_items ci
   where ci.user_id = v_order.buyer_id
     and ci.product_id in (select product_id from public.order_items where order_id = v_order.id);

  select coalesce(sum(quantity), 0) into v_units from public.order_items where order_id = v_order.id;
  select owner_id into v_seller from public.stores where id = v_order.store_id;

  if v_seller is not null then
    insert into public.notifications (user_id, type, params, link)
    values (
      v_seller,
      'new_order',
      jsonb_build_object(
        'order', v_order.order_number,
        'amount', jsonb_build_object('money', v_order.subtotal, 'currency', v_order.currency),
        'items', jsonb_build_object('count', v_units)
      ),
      '/dashboard/orders/ORD-' || v_order.order_number
    );
  end if;

  return 'paid';
end $$;

revoke all on function public.create_checkout_order(uuid, uuid, text, jsonb, numeric) from public, anon, authenticated;
revoke all on function public.mark_order_paid(text, bigint, text, bigint) from public, anon, authenticated;
grant execute on function public.create_checkout_order(uuid, uuid, text, jsonb, numeric) to service_role;
grant execute on function public.mark_order_paid(text, bigint, text, bigint) to service_role;

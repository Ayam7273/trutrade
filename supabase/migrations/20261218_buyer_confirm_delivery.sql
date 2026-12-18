-- Buyer side of escrow, plus the delivery fields checkout already collects.
--
-- 1. orders.ship_postcode and orders.delivery_notes: the checkout form asks
--    for these, but there was nowhere to store them.
-- 2. buyer_confirm_delivery(order): the buyer says the parcel arrived. The
--    order becomes 'delivered', the seller's held sale money for that order
--    becomes available (wallet_transactions sale: pending -> completed), and
--    the seller gets a notification. Only the buyer, only for a paid order
--    that the seller has marked shipped.
--
-- Not covered yet (team decisions): automatic release after N days if the
-- buyer never confirms, and disputes.

alter table public.orders
  add column if not exists ship_postcode text,
  add column if not exists delivery_notes text;

create or replace function public.buyer_confirm_delivery(p_order uuid)
returns public.orders
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_order public.orders;
  v_seller uuid;
begin
  select o.* into v_order
  from public.orders o
  where o.id = p_order and o.buyer_id = auth.uid()
  for update;

  if not found then raise exception 'Order not found'; end if;

  if v_order.payment_status <> 'paid' or v_order.status <> 'shipped' then
    raise exception 'Only a paid order that has been shipped can be confirmed';
  end if;

  update public.orders
     set status = 'delivered'
   where id = p_order
   returning * into v_order;

  insert into public.order_events (order_id, event)
  values (p_order, 'delivered');

  -- Release the held money for this order to the seller's available balance.
  update public.wallet_transactions
     set status = 'completed'
   where order_id = p_order and type = 'sale' and status = 'pending';

  select s.owner_id into v_seller from public.stores s where s.id = v_order.store_id;
  if v_seller is not null then
    insert into public.notifications (user_id, type, params, link)
    values (
      v_seller,
      'payment',
      jsonb_build_object(
        'order', v_order.order_number,
        'amount', jsonb_build_object('money', v_order.subtotal, 'currency', v_order.currency)
      ),
      '/dashboard/orders/ORD-' || v_order.order_number
    );
  end if;

  return v_order;
end $$;

revoke all on function public.buyer_confirm_delivery(uuid) from public, anon;
grant execute on function public.buyer_confirm_delivery(uuid) to authenticated;

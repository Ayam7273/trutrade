-- Buyers can use their cart, save favourite stores and leave reviews without
-- identity verification. The team decided (PROGRESS.md, 2026-10-26) that
-- verification does not gate interaction; these policies still required it,
-- so with Yoti not live no buyer could add to a cart.
--
-- Ownership checks are unchanged: a user can only touch their own rows.
-- Seller-side rules (public store visibility, order updates) are not changed here.

begin;

drop policy if exists "cart_insert" on public.cart_items;
create policy "cart_insert" on public.cart_items
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.products p where p.id = cart_items.product_id)
  );

drop policy if exists "cart_update" on public.cart_items;
create policy "cart_update" on public.cart_items
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "cart_delete" on public.cart_items;
create policy "cart_delete" on public.cart_items
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "fav_insert" on public.favourite_stores;
create policy "fav_insert" on public.favourite_stores
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "fav_delete" on public.favourite_stores;
create policy "fav_delete" on public.favourite_stores
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "reviews_insert" on public.reviews;
create policy "reviews_insert" on public.reviews
  for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and exists (
      select 1
      from public.orders o
      join public.order_items oi on oi.order_id = o.id
      where o.id = reviews.order_id
        and o.buyer_id = auth.uid()
        and o.status = 'delivered'
        and oi.product_id = reviews.product_id
    )
  );

commit;

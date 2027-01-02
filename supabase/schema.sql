-- TruTrade database structure (public schema), exported from the live Supabase
-- project with pg_dump --schema-only on 2027-01-02. Structure only, no data.
-- Regenerate after any change made in the Supabase dashboard so git stays the
-- record of what is live. See supabase/README.md.
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.2

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA "public";


--
-- Name: SCHEMA "public"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA "public" IS 'standard public schema';


SET default_tablespace = '';

SET default_table_access_method = "heap";

--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" bigint NOT NULL,
    "buyer_id" "uuid" NOT NULL,
    "store_id" "uuid" NOT NULL,
    "currency" "text" DEFAULT 'GBP'::"text" NOT NULL,
    "subtotal" numeric(14,2) NOT NULL,
    "escrow_fee" numeric(14,2) DEFAULT 0 NOT NULL,
    "delivery_fee" numeric(14,2) DEFAULT 0 NOT NULL,
    "total" numeric(14,2) NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "payment_status" "text" DEFAULT 'unpaid'::"text" NOT NULL,
    "customer_name" "text" NOT NULL,
    "customer_email" "text",
    "customer_phone" "text",
    "delivery_method" "text",
    "ship_street" "text",
    "ship_area" "text",
    "ship_city" "text",
    "ship_country" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ship_postcode" "text",
    "delivery_notes" "text",
    "payment_reference" "text",
    "charge_currency" "text",
    "charge_amount" bigint,
    "fx_rate" numeric(18,6),
    "paystack_transaction_id" bigint,
    "paid_at" timestamp with time zone,
    CONSTRAINT "orders_check" CHECK (("total" = (("subtotal" + "escrow_fee") + "delivery_fee"))),
    CONSTRAINT "orders_delivery_fee_check" CHECK (("delivery_fee" >= (0)::numeric)),
    CONSTRAINT "orders_escrow_fee_check" CHECK (("escrow_fee" >= (0)::numeric)),
    CONSTRAINT "orders_gbp_only" CHECK (("currency" = 'GBP'::"text")),
    CONSTRAINT "orders_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['unpaid'::"text", 'paid'::"text", 'refunded'::"text"]))),
    CONSTRAINT "orders_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'shipped'::"text", 'delivered'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "orders_subtotal_check" CHECK (("subtotal" >= (0)::numeric)),
    CONSTRAINT "orders_total_check" CHECK (("total" >= (0)::numeric))
);


--
-- Name: buyer_confirm_delivery("uuid"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."buyer_confirm_delivery"("p_order" "uuid") RETURNS "public"."orders"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


--
-- Name: create_checkout_order("uuid", "uuid", "text", "jsonb", numeric); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."create_checkout_order"("p_buyer" "uuid", "p_store" "uuid", "p_email" "text", "p_delivery" "jsonb", "p_escrow_rate" numeric) RETURNS "public"."orders"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $_$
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
end $_$;


--
-- Name: create_store_for_new_seller(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."create_store_for_new_seller"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare v_email text;
begin
  if new.role = 'seller' and old.role is distinct from 'seller' then
    select email into v_email from auth.users where id = new.id;
    insert into public.stores (owner_id, name, email, phone, is_active)
    values (
      new.id,
      coalesce(nullif(trim(concat_ws(' ', new.first_name, new.last_name)), '') || '''s Store', 'My Store'),
      v_email,
      new.phone,
      false
    )
    on conflict (owner_id) do nothing;
  end if;
  return new;
end $$;


--
-- Name: ensure_seller_store(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."ensure_seller_store"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  store_slug text;
begin
  if new.role is distinct from 'seller' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.role is not distinct from 'seller' then
    return new;
  end if;

  if exists (select 1 from public.stores where owner_id = new.id) then
    return new;
  end if;

  store_slug := 'store-' || substr(replace(new.id::text, '-', ''), 1, 16);

  begin
    insert into public.stores (owner_id, name, slug, is_active, currency)
    values (new.id, 'My Store', store_slug, false, 'GBP');
  exception
    when unique_violation then
      null;
    when others then
      raise warning 'ensure_seller_store skipped for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  chosen text;
begin
  chosen := coalesce(
    new.raw_user_meta_data ->> 'account_type',
    new.raw_user_meta_data ->> 'role'
  );
  if chosen is not null and chosen not in ('buyer', 'seller') then
    chosen := null;
  end if;

  insert into public.profiles (id, first_name, last_name, phone, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name',
    new.raw_user_meta_data ->> 'phone',
    chosen
  )
  on conflict (id) do update
    set first_name = coalesce(public.profiles.first_name, excluded.first_name),
        last_name = coalesce(public.profiles.last_name, excluded.last_name),
        phone = coalesce(public.profiles.phone, excluded.phone),
        role = coalesce(public.profiles.role, excluded.role);

  return new;
end;
$$;


--
-- Name: is_user_verified("uuid"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."is_user_verified"("uid" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (select 1 from public.profiles
                 where id = uid and verification_status = 'verified');
$$;


--
-- Name: is_verified(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."is_verified"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and verification_status = 'verified');
$$;


--
-- Name: is_verified_seller(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."is_verified_seller"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'seller' and verification_status = 'verified');
$$;


--
-- Name: lock_role_after_set(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."lock_role_after_set"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if old.role is not null and new.role is distinct from old.role then
    raise exception 'role cannot be changed once set';
  end if;
  return new;
end;
$$;


--
-- Name: mark_order_paid("text", bigint, "text", bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."mark_order_paid"("p_reference" "text", "p_amount" bigint, "p_currency" "text", "p_transaction_id" bigint) RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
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


--
-- Name: product_images_limit(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."product_images_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if (select count(*) from public.product_images where product_id = new.product_id) >= 6 then
    raise exception 'A product can have at most 6 images';
  end if;
  return new;
end $$;


--
-- Name: reviews_before_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."reviews_before_insert"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  select p.store_id, p.name into new.store_id, new.product_name
  from public.products p where p.id = new.product_id;
  select coalesce(nullif(trim(concat_ws(' ', first_name, last_name)), ''), 'TruTrade buyer')
    into new.author_name
  from public.profiles where id = new.buyer_id;
  return new;
end $$;


--
-- Name: reviews_stamp_reply(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."reviews_stamp_reply"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if new.reply_body is distinct from old.reply_body then
    new.replied_at := case when new.reply_body is null then null else now() end;
  end if;
  return new;
end $$;


--
-- Name: seller_update_order_status("uuid", "text", "text", "text", "text"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text" DEFAULT NULL::"text", "p_tracking" "text" DEFAULT NULL::"text", "p_reason" "text" DEFAULT NULL::"text") RETURNS "public"."orders"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare v_order public.orders;
begin
  if not public.is_verified_seller() then
    raise exception 'Only verified sellers can update orders';
  end if;

  select o.* into v_order
  from public.orders o
  join public.stores s on s.id = o.store_id
  where o.id = p_order and s.owner_id = auth.uid()
  for update of o;

  if not found then raise exception 'Order not found'; end if;

  if v_order.payment_status <> 'paid'
     or not (
       (v_order.status = 'pending'    and p_status in ('processing', 'cancelled')) or
       (v_order.status = 'processing' and p_status in ('shipped', 'cancelled'))
     )
  then
    raise exception 'Cannot move an order from % to %', v_order.status, p_status;
  end if;

  update public.orders
     set status = p_status,
         payment_status = case when p_status = 'cancelled' then 'refunded' else payment_status end
   where id = p_order
   returning * into v_order;

  insert into public.order_events (order_id, event, carrier, tracking, reason)
  values (p_order, p_status, p_carrier, p_tracking, p_reason);

  if p_status = 'cancelled' then
    insert into public.wallet_transactions (store_id, type, amount, currency, status, order_id)
    values (v_order.store_id, 'refund', -v_order.subtotal, v_order.currency, 'completed', p_order);

    update public.products p
       set stock = p.stock + oi.quantity
      from public.order_items oi
     where oi.order_id = p_order and oi.product_id = p.id;
  end if;

  return v_order;
end $$;


--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: favourite_stores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."favourite_stores" (
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "store_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" bigint NOT NULL,
    "store_id" "uuid" NOT NULL,
    "category" "text",
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "price" numeric(14,2) DEFAULT 0 NOT NULL,
    "compare_at_price" numeric(14,2),
    "discount" smallint,
    "stock" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "currency" "text" DEFAULT 'GBP'::"text" NOT NULL,
    "variations" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "products_check" CHECK ((("compare_at_price" IS NULL) OR ("compare_at_price" > "price"))),
    CONSTRAINT "products_check1" CHECK ((("status" <> 'active'::"text") OR ("price" > (0)::numeric))),
    CONSTRAINT "products_description_check" CHECK (("char_length"("description") <= 1000)),
    CONSTRAINT "products_discount_check" CHECK ((("discount" IS NULL) OR (("discount" >= 0) AND ("discount" <= 90)))),
    CONSTRAINT "products_gbp_only" CHECK (("currency" = 'GBP'::"text")),
    CONSTRAINT "products_name_check" CHECK ((("char_length"("name") >= 1) AND ("char_length"("name") <= 120))),
    CONSTRAINT "products_price_check" CHECK (("price" >= (0)::numeric)),
    CONSTRAINT "products_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'draft'::"text", 'hidden'::"text"]))),
    CONSTRAINT "products_stock_check" CHECK (("stock" >= 0)),
    CONSTRAINT "products_variations_check" CHECK (("jsonb_typeof"("variations") = 'array'::"text"))
);


--
-- Name: reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "review_number" bigint NOT NULL,
    "store_id" "uuid" NOT NULL,
    "product_id" "uuid",
    "product_name" "text" NOT NULL,
    "order_id" "uuid",
    "buyer_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "author_name" "text" NOT NULL,
    "rating" smallint NOT NULL,
    "body" "text" DEFAULT ''::"text" NOT NULL,
    "reply_body" "text",
    "replied_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "reviews_body_check" CHECK (("char_length"("body") <= 2000)),
    CONSTRAINT "reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5))),
    CONSTRAINT "reviews_reply_body_check" CHECK (("char_length"("reply_body") <= 1000))
);


--
-- Name: stores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."stores" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "category" "text",
    "description" "text",
    "email" "text",
    "phone" "text",
    "location" "text",
    "logo_url" "text",
    "banner_url" "text",
    "currency" "text" DEFAULT 'GBP'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "stores_description_check" CHECK (("char_length"("description") <= 500)),
    CONSTRAINT "stores_gbp_only" CHECK (("currency" = 'GBP'::"text")),
    CONSTRAINT "stores_name_check" CHECK ((("char_length"("name") >= 2) AND ("char_length"("name") <= 60))),
    CONSTRAINT "stores_slug_check" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


--
-- Name: store_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW "public"."store_stats" AS
 SELECT "id" AS "store_id",
    (( SELECT "count"(*) AS "count"
           FROM "public"."products" "p"
          WHERE (("p"."store_id" = "s"."id") AND ("p"."status" = 'active'::"text"))))::integer AS "product_count",
    (( SELECT "count"(*) AS "count"
           FROM "public"."favourite_stores" "f"
          WHERE ("f"."store_id" = "s"."id")))::integer AS "followers",
    (( SELECT "count"(*) AS "count"
           FROM "public"."reviews" "r"
          WHERE ("r"."store_id" = "s"."id")))::integer AS "review_count",
    ( SELECT "round"("avg"("r"."rating"), 1) AS "round"
           FROM "public"."reviews" "r"
          WHERE ("r"."store_id" = "s"."id")) AS "rating"
   FROM "public"."stores" "s"
  WHERE (("owner_id" = "auth"."uid"()) OR ("is_active" AND "public"."is_user_verified"("owner_id")));


--
-- Name: store_stats("public"."stores"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."store_stats"("public"."stores") RETURNS SETOF "public"."store_stats"
    LANGUAGE "sql" STABLE ROWS 1
    SET "search_path" TO 'public'
    AS $_$
  select * from public.store_stats where store_id = $1.id;
$_$;


--
-- Name: stores_before_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."stores_before_insert"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
declare base text; candidate text; n integer := 1;
begin
  if new.slug is null or new.slug = '' then
    base := left(public.trutrade_slugify(new.name), 40);
    candidate := base;
    while exists (select 1 from public.stores where slug = candidate) loop
      n := n + 1;
      candidate := base || '-' || n;
    end loop;
    new.slug := candidate;
  end if;
  return new;
end $$;


--
-- Name: stores_guard_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."stores_guard_update"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.slug := old.slug;
  new.owner_id := old.owner_id;
  return new;
end $$;


--
-- Name: sync_profile_phone(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."sync_profile_phone"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if new.phone is not null
     and new.phone_confirmed_at is not null
     and (
       old.phone is distinct from new.phone
       or old.phone_confirmed_at is distinct from new.phone_confirmed_at
     )
  then
    update public.profiles
       set phone = '+' || new.phone,   -- auth.users stores E.164 without the '+'
           phone_verified = true
     where id = new.id;
  end if;
  return new;
end;
$$;


--
-- Name: trutrade_set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."trutrade_set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end $$;


--
-- Name: trutrade_slugify("text"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION "public"."trutrade_slugify"("txt" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  select coalesce(
    nullif(trim(both '-' from regexp_replace(
      regexp_replace(lower(coalesce(txt, '')), '[''’]', '', 'g'),
      '[^a-z0-9]+', '-', 'g')), ''),
    'store'
  );
$$;


--
-- Name: cart_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."cart_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "selected_variations" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cart_items_quantity_check" CHECK ((("quantity" >= 1) AND ("quantity" <= 99)))
);


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."categories" (
    "name" "text" NOT NULL,
    "icon" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "params" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "link" "text",
    "read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "notifications_type_check" CHECK (("type" = ANY (ARRAY['new_order'::"text", 'payment'::"text", 'low_stock'::"text", 'new_review'::"text", 'payout'::"text", 'system'::"text"])))
);


--
-- Name: order_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."order_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "event" "text" NOT NULL,
    "at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "carrier" "text",
    "tracking" "text",
    "reason" "text",
    CONSTRAINT "order_events_event_check" CHECK (("event" = ANY (ARRAY['placed'::"text", 'paid'::"text", 'processing'::"text", 'shipped'::"text", 'delivered'::"text", 'cancelled'::"text"])))
);


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "product_id" "uuid",
    "product_name" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "unit_price" numeric(14,2) NOT NULL,
    "line_total" numeric(14,2) GENERATED ALWAYS AS (("unit_price" * ("quantity")::numeric)) STORED,
    "image_url" "text",
    "selected_variations" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "order_items_quantity_check" CHECK (("quantity" > 0)),
    CONSTRAINT "order_items_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


--
-- Name: orders_order_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE "public"."orders" ALTER COLUMN "order_number" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."orders_order_number_seq"
    START WITH 10001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: product_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "url" "text" NOT NULL,
    "path" "text",
    "position" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: product_ratings; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW "public"."product_ratings" AS
 SELECT "r"."product_id",
    "round"("avg"("r"."rating"), 1) AS "rating",
    ("count"(*))::integer AS "review_count"
   FROM (("public"."reviews" "r"
     JOIN "public"."products" "p" ON (("p"."id" = "r"."product_id")))
     JOIN "public"."stores" "s" ON (("s"."id" = "p"."store_id")))
  WHERE (("r"."product_id" IS NOT NULL) AND (("s"."owner_id" = "auth"."uid"()) OR (("p"."status" = 'active'::"text") AND "s"."is_active" AND "public"."is_user_verified"("s"."owner_id"))))
  GROUP BY "r"."product_id";


--
-- Name: products_code_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE "public"."products" ALTER COLUMN "code" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."products_code_seq"
    START WITH 1001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."profiles" (
    "id" "uuid" NOT NULL,
    "role" "text",
    "first_name" "text",
    "last_name" "text",
    "phone" "text",
    "phone_verified" boolean DEFAULT false NOT NULL,
    "country" "text",
    "verification_status" "text" DEFAULT 'unverified'::"text" NOT NULL,
    "id_document_url" "text",
    "smile_id_job_id" "text",
    "smile_id_result" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['buyer'::"text", 'seller'::"text"]))),
    CONSTRAINT "profiles_verification_status_check" CHECK (("verification_status" = ANY (ARRAY['unverified'::"text", 'pending'::"text", 'verified'::"text", 'rejected'::"text"])))
);


--
-- Name: reviews_review_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE "public"."reviews" ALTER COLUMN "review_number" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."reviews_review_number_seq"
    START WITH 1001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: store_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."store_categories" (
    "name" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL
);


--
-- Name: wallet_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."wallet_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "txn_number" bigint NOT NULL,
    "store_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "amount" numeric(14,2) NOT NULL,
    "currency" "text" DEFAULT 'GBP'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "order_id" "uuid",
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "wallet_transactions_gbp_only" CHECK (("currency" = 'GBP'::"text")),
    CONSTRAINT "wallet_transactions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'completed'::"text", 'failed'::"text"]))),
    CONSTRAINT "wallet_transactions_type_check" CHECK (("type" = ANY (ARRAY['sale'::"text", 'payout'::"text", 'fee'::"text", 'refund'::"text"])))
);


--
-- Name: wallet_transactions_txn_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE "public"."wallet_transactions" ALTER COLUMN "txn_number" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."wallet_transactions_txn_number_seq"
    START WITH 98001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: withdrawal_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE "public"."withdrawal_accounts" (
    "store_id" "uuid" NOT NULL,
    "bank" "text" NOT NULL,
    "holder" "text" NOT NULL,
    "last4" "text" NOT NULL,
    "verified" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "withdrawal_accounts_last4_check" CHECK (("last4" ~ '^[0-9]{4}$'::"text"))
);


--
-- Name: cart_items cart_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id");


--
-- Name: cart_items cart_items_user_id_product_id_selected_variations_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_user_id_product_id_selected_variations_key" UNIQUE ("user_id", "product_id", "selected_variations");


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("name");


--
-- Name: favourite_stores favourite_stores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."favourite_stores"
    ADD CONSTRAINT "favourite_stores_pkey" PRIMARY KEY ("user_id", "store_id");


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");


--
-- Name: order_events order_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."order_events"
    ADD CONSTRAINT "order_events_pkey" PRIMARY KEY ("id");


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_pkey" PRIMARY KEY ("id");


--
-- Name: orders orders_order_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_order_number_key" UNIQUE ("order_number");


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");


--
-- Name: product_images product_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_pkey" PRIMARY KEY ("id");


--
-- Name: products products_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_code_key" UNIQUE ("code");


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");


--
-- Name: reviews reviews_buyer_id_order_id_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_buyer_id_order_id_product_id_key" UNIQUE ("buyer_id", "order_id", "product_id");


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_pkey" PRIMARY KEY ("id");


--
-- Name: reviews reviews_review_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_review_number_key" UNIQUE ("review_number");


--
-- Name: store_categories store_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."store_categories"
    ADD CONSTRAINT "store_categories_pkey" PRIMARY KEY ("name");


--
-- Name: stores stores_owner_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_owner_id_key" UNIQUE ("owner_id");


--
-- Name: stores stores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_pkey" PRIMARY KEY ("id");


--
-- Name: stores stores_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_slug_key" UNIQUE ("slug");


--
-- Name: wallet_transactions wallet_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."wallet_transactions"
    ADD CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id");


--
-- Name: wallet_transactions wallet_transactions_txn_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."wallet_transactions"
    ADD CONSTRAINT "wallet_transactions_txn_number_key" UNIQUE ("txn_number");


--
-- Name: withdrawal_accounts withdrawal_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."withdrawal_accounts"
    ADD CONSTRAINT "withdrawal_accounts_pkey" PRIMARY KEY ("store_id");


--
-- Name: notifications_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "notifications_user_idx" ON "public"."notifications" USING "btree" ("user_id", "created_at" DESC);


--
-- Name: order_events_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "order_events_order_idx" ON "public"."order_events" USING "btree" ("order_id", "at");


--
-- Name: order_items_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "order_items_order_idx" ON "public"."order_items" USING "btree" ("order_id");


--
-- Name: orders_buyer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "orders_buyer_idx" ON "public"."orders" USING "btree" ("buyer_id", "created_at" DESC);


--
-- Name: orders_payment_reference_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "orders_payment_reference_key" ON "public"."orders" USING "btree" ("payment_reference") WHERE ("payment_reference" IS NOT NULL);


--
-- Name: orders_store_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "orders_store_idx" ON "public"."orders" USING "btree" ("store_id", "created_at" DESC);


--
-- Name: product_images_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "product_images_idx" ON "public"."product_images" USING "btree" ("product_id", "position");


--
-- Name: products_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "products_category_idx" ON "public"."products" USING "btree" ("category");


--
-- Name: products_feed_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "products_feed_idx" ON "public"."products" USING "btree" ("status", "created_at" DESC);


--
-- Name: products_store_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "products_store_idx" ON "public"."products" USING "btree" ("store_id");


--
-- Name: reviews_store_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "reviews_store_idx" ON "public"."reviews" USING "btree" ("store_id", "created_at" DESC);


--
-- Name: wallet_txn_store_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "wallet_txn_store_idx" ON "public"."wallet_transactions" USING "btree" ("store_id", "created_at" DESC);


--
-- Name: orders orders_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "orders_set_updated_at" BEFORE UPDATE ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."trutrade_set_updated_at"();


--
-- Name: product_images product_images_limit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "product_images_limit" BEFORE INSERT ON "public"."product_images" FOR EACH ROW EXECUTE FUNCTION "public"."product_images_limit"();


--
-- Name: products products_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "products_set_updated_at" BEFORE UPDATE ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."trutrade_set_updated_at"();


--
-- Name: profiles profiles_ensure_seller_store; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "profiles_ensure_seller_store" AFTER INSERT OR UPDATE OF "role" ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."ensure_seller_store"();


--
-- Name: profiles profiles_lock_role; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "profiles_lock_role" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."lock_role_after_set"();


--
-- Name: profiles profiles_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "profiles_set_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();


--
-- Name: reviews reviews_before_insert; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "reviews_before_insert" BEFORE INSERT ON "public"."reviews" FOR EACH ROW EXECUTE FUNCTION "public"."reviews_before_insert"();


--
-- Name: reviews reviews_stamp_reply; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "reviews_stamp_reply" BEFORE UPDATE ON "public"."reviews" FOR EACH ROW EXECUTE FUNCTION "public"."reviews_stamp_reply"();


--
-- Name: stores stores_before_insert; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "stores_before_insert" BEFORE INSERT ON "public"."stores" FOR EACH ROW EXECUTE FUNCTION "public"."stores_before_insert"();


--
-- Name: stores stores_guard_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "stores_guard_update" BEFORE UPDATE ON "public"."stores" FOR EACH ROW EXECUTE FUNCTION "public"."stores_guard_update"();


--
-- Name: stores stores_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER "stores_set_updated_at" BEFORE UPDATE ON "public"."stores" FOR EACH ROW EXECUTE FUNCTION "public"."trutrade_set_updated_at"();


--
-- Name: cart_items cart_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;


--
-- Name: cart_items cart_items_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;


--
-- Name: favourite_stores favourite_stores_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."favourite_stores"
    ADD CONSTRAINT "favourite_stores_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;


--
-- Name: favourite_stores favourite_stores_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."favourite_stores"
    ADD CONSTRAINT "favourite_stores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;


--
-- Name: order_events order_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."order_events"
    ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;


--
-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;


--
-- Name: orders orders_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;


--
-- Name: orders orders_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE RESTRICT;


--
-- Name: product_images product_images_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;


--
-- Name: products products_category_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_category_fkey" FOREIGN KEY ("category") REFERENCES "public"."categories"("name");


--
-- Name: products products_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;


--
-- Name: reviews reviews_buyer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;


--
-- Name: reviews reviews_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;


--
-- Name: reviews reviews_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;


--
-- Name: reviews reviews_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;


--
-- Name: stores stores_category_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_category_fkey" FOREIGN KEY ("category") REFERENCES "public"."store_categories"("name");


--
-- Name: stores stores_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."stores"
    ADD CONSTRAINT "stores_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;


--
-- Name: wallet_transactions wallet_transactions_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."wallet_transactions"
    ADD CONSTRAINT "wallet_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;


--
-- Name: wallet_transactions wallet_transactions_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."wallet_transactions"
    ADD CONSTRAINT "wallet_transactions_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE RESTRICT;


--
-- Name: withdrawal_accounts withdrawal_accounts_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY "public"."withdrawal_accounts"
    ADD CONSTRAINT "withdrawal_accounts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE CASCADE;


--
-- Name: profiles Users can update their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE USING (("auth"."uid"() = "id"));


--
-- Name: profiles Users can view their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own profile" ON "public"."profiles" FOR SELECT USING (("auth"."uid"() = "id"));


--
-- Name: cart_items cart_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "cart_delete" ON "public"."cart_items" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));


--
-- Name: cart_items cart_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "cart_insert" ON "public"."cart_items" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "public"."products" "p"
  WHERE ("p"."id" = "cart_items"."product_id")))));


--
-- Name: cart_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."cart_items" ENABLE ROW LEVEL SECURITY;

--
-- Name: cart_items cart_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "cart_select" ON "public"."cart_items" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));


--
-- Name: cart_items cart_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "cart_update" ON "public"."cart_items" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));


--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;

--
-- Name: categories categories_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "categories_select" ON "public"."categories" FOR SELECT TO "authenticated", "anon" USING ("is_active");


--
-- Name: favourite_stores fav_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "fav_delete" ON "public"."favourite_stores" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));


--
-- Name: favourite_stores fav_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "fav_insert" ON "public"."favourite_stores" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));


--
-- Name: favourite_stores fav_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "fav_select" ON "public"."favourite_stores" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));


--
-- Name: favourite_stores; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."favourite_stores" ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications notifications_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "notifications_select" ON "public"."notifications" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));


--
-- Name: notifications notifications_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "notifications_update" ON "public"."notifications" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));


--
-- Name: order_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."order_events" ENABLE ROW LEVEL SECURITY;

--
-- Name: order_events order_events_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "order_events_select" ON "public"."order_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE ("o"."id" = "order_events"."order_id"))));


--
-- Name: order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."order_items" ENABLE ROW LEVEL SECURITY;

--
-- Name: order_items order_items_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "order_items_select" ON "public"."order_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE ("o"."id" = "order_items"."order_id"))));


--
-- Name: orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;

--
-- Name: orders orders_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "orders_select" ON "public"."orders" FOR SELECT TO "authenticated" USING ((("buyer_id" = "auth"."uid"()) OR (("payment_status" <> 'unpaid'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "orders"."store_id") AND ("s"."owner_id" = "auth"."uid"())))))));


--
-- Name: product_images; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."product_images" ENABLE ROW LEVEL SECURITY;

--
-- Name: product_images product_images_all_own_store_tt; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "product_images_all_own_store_tt" ON "public"."product_images" USING ((EXISTS ( SELECT 1
   FROM ("public"."products" "p"
     JOIN "public"."stores" "s" ON (("s"."id" = "p"."store_id")))
  WHERE (("p"."id" = "product_images"."product_id") AND ("s"."owner_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."products" "p"
     JOIN "public"."stores" "s" ON (("s"."id" = "p"."store_id")))
  WHERE (("p"."id" = "product_images"."product_id") AND ("s"."owner_id" = "auth"."uid"())))));


--
-- Name: product_images product_images_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "product_images_select" ON "public"."product_images" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."products" "p"
  WHERE ("p"."id" = "product_images"."product_id"))));


--
-- Name: product_images product_images_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "product_images_write" ON "public"."product_images" TO "authenticated" USING (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM ("public"."products" "p"
     JOIN "public"."stores" "s" ON (("s"."id" = "p"."store_id")))
  WHERE (("p"."id" = "product_images"."product_id") AND ("s"."owner_id" = "auth"."uid"())))))) WITH CHECK (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM ("public"."products" "p"
     JOIN "public"."stores" "s" ON (("s"."id" = "p"."store_id")))
  WHERE (("p"."id" = "product_images"."product_id") AND ("s"."owner_id" = "auth"."uid"()))))));


--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;

--
-- Name: products products_all_own_store_tt; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "products_all_own_store_tt" ON "public"."products" USING ((EXISTS ( SELECT 1
   FROM "public"."stores"
  WHERE (("stores"."id" = "products"."store_id") AND ("stores"."owner_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."stores"
  WHERE (("stores"."id" = "products"."store_id") AND ("stores"."owner_id" = "auth"."uid"())))));


--
-- Name: products products_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "products_delete" ON "public"."products" FOR DELETE TO "authenticated" USING (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND ("s"."owner_id" = "auth"."uid"()))))));


--
-- Name: products products_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "products_insert" ON "public"."products" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND ("s"."owner_id" = "auth"."uid"()))))));


--
-- Name: products products_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "products_select" ON "public"."products" FOR SELECT TO "authenticated", "anon" USING (((EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND ("s"."owner_id" = "auth"."uid"())))) OR (("status" = 'active'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND "s"."is_active" AND "public"."is_user_verified"("s"."owner_id")))))));


--
-- Name: products products_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "products_update" ON "public"."products" FOR UPDATE TO "authenticated" USING (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND ("s"."owner_id" = "auth"."uid"())))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "products"."store_id") AND ("s"."owner_id" = "auth"."uid"())))));


--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

--
-- Name: reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."reviews" ENABLE ROW LEVEL SECURITY;

--
-- Name: reviews reviews_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "reviews_insert" ON "public"."reviews" FOR INSERT TO "authenticated" WITH CHECK ((("buyer_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("public"."orders" "o"
     JOIN "public"."order_items" "oi" ON (("oi"."order_id" = "o"."id")))
  WHERE (("o"."id" = "reviews"."order_id") AND ("o"."buyer_id" = "auth"."uid"()) AND ("o"."status" = 'delivered'::"text") AND ("oi"."product_id" = "reviews"."product_id"))))));


--
-- Name: reviews reviews_reply; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "reviews_reply" ON "public"."reviews" FOR UPDATE TO "authenticated" USING (("public"."is_verified"() AND (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "reviews"."store_id") AND ("s"."owner_id" = "auth"."uid"())))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "reviews"."store_id") AND ("s"."owner_id" = "auth"."uid"())))));


--
-- Name: reviews reviews_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "reviews_select" ON "public"."reviews" FOR SELECT TO "authenticated", "anon" USING ((("buyer_id" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "reviews"."store_id") AND (("s"."owner_id" = "auth"."uid"()) OR ("s"."is_active" AND "public"."is_user_verified"("s"."owner_id"))))))));


--
-- Name: store_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."store_categories" ENABLE ROW LEVEL SECURITY;

--
-- Name: store_categories store_categories_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "store_categories_select" ON "public"."store_categories" FOR SELECT TO "authenticated", "anon" USING (true);


--
-- Name: stores; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."stores" ENABLE ROW LEVEL SECURITY;

--
-- Name: stores stores_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stores_insert" ON "public"."stores" FOR INSERT TO "authenticated" WITH CHECK ((("owner_id" = "auth"."uid"()) AND "public"."is_verified_seller"()));


--
-- Name: stores stores_insert_seller_tt; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stores_insert_seller_tt" ON "public"."stores" FOR INSERT WITH CHECK ((("auth"."uid"() = "owner_id") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."role" = 'seller'::"text"))))));


--
-- Name: stores stores_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stores_select" ON "public"."stores" FOR SELECT TO "authenticated", "anon" USING ((("owner_id" = "auth"."uid"()) OR ("is_active" AND "public"."is_user_verified"("owner_id"))));


--
-- Name: stores stores_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stores_update" ON "public"."stores" FOR UPDATE TO "authenticated" USING ((("owner_id" = "auth"."uid"()) AND "public"."is_verified"())) WITH CHECK (("owner_id" = "auth"."uid"()));


--
-- Name: stores stores_update_seller_tt; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stores_update_seller_tt" ON "public"."stores" FOR UPDATE USING (("auth"."uid"() = "owner_id")) WITH CHECK (("auth"."uid"() = "owner_id"));


--
-- Name: wallet_transactions wallet_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "wallet_select" ON "public"."wallet_transactions" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "wallet_transactions"."store_id") AND ("s"."owner_id" = "auth"."uid"())))));


--
-- Name: wallet_transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."wallet_transactions" ENABLE ROW LEVEL SECURITY;

--
-- Name: withdrawal_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."withdrawal_accounts" ENABLE ROW LEVEL SECURITY;

--
-- Name: withdrawal_accounts withdrawal_accounts_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "withdrawal_accounts_select" ON "public"."withdrawal_accounts" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."stores" "s"
  WHERE (("s"."id" = "withdrawal_accounts"."store_id") AND ("s"."owner_id" = "auth"."uid"())))));


--
-- Name: SCHEMA "public"; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";


--
-- Name: TABLE "orders"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";


--
-- Name: FUNCTION "buyer_confirm_delivery"("p_order" "uuid"); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."buyer_confirm_delivery"("p_order" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."buyer_confirm_delivery"("p_order" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."buyer_confirm_delivery"("p_order" "uuid") TO "service_role";


--
-- Name: FUNCTION "create_checkout_order"("p_buyer" "uuid", "p_store" "uuid", "p_email" "text", "p_delivery" "jsonb", "p_escrow_rate" numeric); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."create_checkout_order"("p_buyer" "uuid", "p_store" "uuid", "p_email" "text", "p_delivery" "jsonb", "p_escrow_rate" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_checkout_order"("p_buyer" "uuid", "p_store" "uuid", "p_email" "text", "p_delivery" "jsonb", "p_escrow_rate" numeric) TO "service_role";


--
-- Name: FUNCTION "create_store_for_new_seller"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."create_store_for_new_seller"() TO "anon";
GRANT ALL ON FUNCTION "public"."create_store_for_new_seller"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_store_for_new_seller"() TO "service_role";


--
-- Name: FUNCTION "ensure_seller_store"(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."ensure_seller_store"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ensure_seller_store"() TO "service_role";


--
-- Name: FUNCTION "handle_new_user"(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";


--
-- Name: FUNCTION "is_user_verified"("uid" "uuid"); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."is_user_verified"("uid" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_user_verified"("uid" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_user_verified"("uid" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_user_verified"("uid" "uuid") TO "service_role";


--
-- Name: FUNCTION "is_verified"(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."is_verified"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_verified"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_verified"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_verified"() TO "service_role";


--
-- Name: FUNCTION "is_verified_seller"(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."is_verified_seller"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_verified_seller"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_verified_seller"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_verified_seller"() TO "service_role";


--
-- Name: FUNCTION "lock_role_after_set"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."lock_role_after_set"() TO "anon";
GRANT ALL ON FUNCTION "public"."lock_role_after_set"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."lock_role_after_set"() TO "service_role";


--
-- Name: FUNCTION "mark_order_paid"("p_reference" "text", "p_amount" bigint, "p_currency" "text", "p_transaction_id" bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."mark_order_paid"("p_reference" "text", "p_amount" bigint, "p_currency" "text", "p_transaction_id" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_order_paid"("p_reference" "text", "p_amount" bigint, "p_currency" "text", "p_transaction_id" bigint) TO "service_role";


--
-- Name: FUNCTION "product_images_limit"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."product_images_limit"() TO "anon";
GRANT ALL ON FUNCTION "public"."product_images_limit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."product_images_limit"() TO "service_role";


--
-- Name: FUNCTION "reviews_before_insert"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."reviews_before_insert"() TO "anon";
GRANT ALL ON FUNCTION "public"."reviews_before_insert"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."reviews_before_insert"() TO "service_role";


--
-- Name: FUNCTION "reviews_stamp_reply"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."reviews_stamp_reply"() TO "anon";
GRANT ALL ON FUNCTION "public"."reviews_stamp_reply"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."reviews_stamp_reply"() TO "service_role";


--
-- Name: FUNCTION "seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text", "p_tracking" "text", "p_reason" "text"); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION "public"."seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text", "p_tracking" "text", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text", "p_tracking" "text", "p_reason" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text", "p_tracking" "text", "p_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."seller_update_order_status"("p_order" "uuid", "p_status" "text", "p_carrier" "text", "p_tracking" "text", "p_reason" "text") TO "service_role";


--
-- Name: FUNCTION "set_updated_at"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";


--
-- Name: TABLE "favourite_stores"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE "public"."favourite_stores" TO "authenticated";
GRANT ALL ON TABLE "public"."favourite_stores" TO "service_role";


--
-- Name: TABLE "products"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."products" TO "anon";
GRANT ALL ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";


--
-- Name: TABLE "reviews"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."reviews" TO "anon";
GRANT SELECT,INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."reviews" TO "service_role";


--
-- Name: COLUMN "reviews"."reply_body"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("reply_body") ON TABLE "public"."reviews" TO "authenticated";


--
-- Name: TABLE "stores"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."stores" TO "anon";
GRANT ALL ON TABLE "public"."stores" TO "authenticated";
GRANT ALL ON TABLE "public"."stores" TO "service_role";


--
-- Name: TABLE "store_stats"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE "public"."store_stats" TO "anon";
GRANT ALL ON TABLE "public"."store_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."store_stats" TO "service_role";


--
-- Name: FUNCTION "store_stats"("public"."stores"); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."store_stats"("public"."stores") TO "anon";
GRANT ALL ON FUNCTION "public"."store_stats"("public"."stores") TO "authenticated";
GRANT ALL ON FUNCTION "public"."store_stats"("public"."stores") TO "service_role";


--
-- Name: FUNCTION "stores_before_insert"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."stores_before_insert"() TO "anon";
GRANT ALL ON FUNCTION "public"."stores_before_insert"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."stores_before_insert"() TO "service_role";


--
-- Name: FUNCTION "stores_guard_update"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."stores_guard_update"() TO "anon";
GRANT ALL ON FUNCTION "public"."stores_guard_update"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."stores_guard_update"() TO "service_role";


--
-- Name: FUNCTION "sync_profile_phone"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."sync_profile_phone"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_profile_phone"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_profile_phone"() TO "service_role";


--
-- Name: FUNCTION "trutrade_set_updated_at"(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."trutrade_set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."trutrade_set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trutrade_set_updated_at"() TO "service_role";


--
-- Name: FUNCTION "trutrade_slugify"("txt" "text"); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION "public"."trutrade_slugify"("txt" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."trutrade_slugify"("txt" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."trutrade_slugify"("txt" "text") TO "service_role";


--
-- Name: TABLE "cart_items"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE "public"."cart_items" TO "authenticated";
GRANT ALL ON TABLE "public"."cart_items" TO "service_role";


--
-- Name: TABLE "categories"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."categories" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";


--
-- Name: TABLE "notifications"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";


--
-- Name: COLUMN "notifications"."read"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("read") ON TABLE "public"."notifications" TO "authenticated";


--
-- Name: TABLE "order_events"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."order_events" TO "authenticated";
GRANT ALL ON TABLE "public"."order_events" TO "service_role";


--
-- Name: TABLE "order_items"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."order_items" TO "service_role";


--
-- Name: SEQUENCE "orders_order_number_seq"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE "public"."orders_order_number_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."orders_order_number_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."orders_order_number_seq" TO "service_role";


--
-- Name: TABLE "product_images"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."product_images" TO "anon";
GRANT ALL ON TABLE "public"."product_images" TO "authenticated";
GRANT ALL ON TABLE "public"."product_images" TO "service_role";


--
-- Name: TABLE "product_ratings"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE "public"."product_ratings" TO "anon";
GRANT ALL ON TABLE "public"."product_ratings" TO "authenticated";
GRANT ALL ON TABLE "public"."product_ratings" TO "service_role";


--
-- Name: SEQUENCE "products_code_seq"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE "public"."products_code_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."products_code_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."products_code_seq" TO "service_role";


--
-- Name: TABLE "profiles"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";


--
-- Name: COLUMN "profiles"."role"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("role") ON TABLE "public"."profiles" TO "authenticated";


--
-- Name: COLUMN "profiles"."first_name"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("first_name") ON TABLE "public"."profiles" TO "authenticated";


--
-- Name: COLUMN "profiles"."last_name"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("last_name") ON TABLE "public"."profiles" TO "authenticated";


--
-- Name: COLUMN "profiles"."country"; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE("country") ON TABLE "public"."profiles" TO "authenticated";


--
-- Name: SEQUENCE "reviews_review_number_seq"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE "public"."reviews_review_number_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."reviews_review_number_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."reviews_review_number_seq" TO "service_role";


--
-- Name: TABLE "store_categories"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."store_categories" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."store_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."store_categories" TO "service_role";


--
-- Name: TABLE "wallet_transactions"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."wallet_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."wallet_transactions" TO "service_role";


--
-- Name: SEQUENCE "wallet_transactions_txn_number_seq"; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE "public"."wallet_transactions_txn_number_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."wallet_transactions_txn_number_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."wallet_transactions_txn_number_seq" TO "service_role";


--
-- Name: TABLE "withdrawal_accounts"; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."withdrawal_accounts" TO "authenticated";
GRANT ALL ON TABLE "public"."withdrawal_accounts" TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";


--
-- PostgreSQL database dump complete
--



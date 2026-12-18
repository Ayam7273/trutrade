# Supabase

`schema.sql` is the structure of the live database's `public` schema: tables,
views, functions, triggers, row-level security policies and grants. It holds no
data. Treat it as the record of what is live: after changing anything in the
Supabase dashboard, export it again and commit the result.

## Exporting the schema

Put the **Session pooler** connection string (Dashboard → Connect → Direct →
Session pooler) in `.env` as `SUPABASE_DB_URL`. It is not `VITE_`-prefixed, so
it never reaches the browser. Then, with PostgreSQL's client tools installed:

```powershell
$url = (Select-String -Path .env -Pattern '^SUPABASE_DB_URL=(.*)$').Matches[0].Groups[1].Value
pg_dump --schema-only --schema=public --no-owner --quote-all-identifiers --dbname=$url > supabase/schema.sql
```

Remove the `\restrict` / `\unrestrict` lines pg_dump adds; they change on every run.

## Outside the public schema

`pg_dump --schema=public` does not include these, so they are listed here.

**Trigger on `auth.users`:** `on_auth_user_created` runs `public.handle_new_user()`
after each sign-up. It creates the `profiles` row and copies `first_name`,
`last_name`, `phone` and `account_type` (buyer/seller) from the sign-up metadata.

**Storage buckets**

| Bucket | Public | Limit | Types |
|---|---|---|---|
| `store-assets` | yes | 5 MB | png, jpeg, webp |
| `product-images` | yes | 5 MB | png, jpeg, webp |
| `verification-documents` | no | none | any (unused since the move to Yoti) |

**Storage policies** on `storage.objects`: anyone can read `store-assets` and
`product-images`. Sellers can upload, replace and delete files only inside a
folder named after their own user id (`assets_seller_*`). An older set of
policies (`trutrade_assets_*`) also exists and additionally requires a verified
profile; because policies are combined with OR, the `assets_seller_*` set is
the one that applies.

## Migrations

Files in `migrations/` are changes applied to the live database, oldest first.
`schema.sql` was exported before `20261218_buyer_actions_without_verification.sql`
was applied, so re-export it after applying new migrations.

## Verifying sellers during the beta

Stores, products and reviews are shown to buyers only when the seller's
profile is verified. Until Yoti is live, the team verifies vetted sellers by
hand with `admin/verify-seller.sql` in the SQL Editor. Buyers do not need to be
verified to use their cart, favourites or reviews.

## Edge Functions

`functions/start-verification` and `functions/yoti-webhook` are scaffolds and
are not deployed.

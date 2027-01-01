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

### Paystack checkout

| Function | Called by | What it does |
| --- | --- | --- |
| `place-order` | Checkout page (signed-in buyer) | Creates an unpaid order from the cart (prices and stock read from the database) and starts a Paystack payment. |
| `verify-payment` | `/checkout/complete` | Checks the payment with Paystack's API and marks the order paid. |
| `paystack-webhook` | Paystack | Same as verify-payment, triggered by Paystack's `charge.success` event. Refund, dispute and transfer events are only logged for now. |

The database side is `migrations/20261229_paystack_checkout.sql`
(`create_checkout_order`, `mark_order_paid`, server-only).

Secrets (Supabase → Edge Functions → Secrets). Never put these in `.env` or git.

| Secret | Value |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` while testing, `sk_live_…` at launch |
| `PAYSTACK_WEBHOOK_SECRET` | `whsec_…` if Paystack gave one for the webhook |
| `PAYSTACK_CURRENCY` | Currency Paystack charges in, e.g. `NGN` |
| `GBP_EXCHANGE_RATE` | Units of that currency per £1, e.g. `2000`. Team decision. |
| `SITE_URLS` | Sites allowed to start a payment, comma-separated, e.g. `http://localhost:5173,https://<production domain>` |
| `ESCROW_FEE_RATE` | Optional, default `0.05`. Must match `src/lib/marketplace.js`. |

Deploy (needs the CLI signed in to the account that owns the project;
`--use-api` means Docker is not needed):

```
npx supabase functions deploy place-order --project-ref wgmjrzwinseogzwxsurw --use-api
npx supabase functions deploy verify-payment --project-ref wgmjrzwinseogzwxsurw --use-api
npx supabase functions deploy paystack-webhook --project-ref wgmjrzwinseogzwxsurw --use-api --no-verify-jwt
```

Paystack webhook URL (Developers → Webhooks, event `charge.success` at least):
`https://wgmjrzwinseogzwxsurw.supabase.co/functions/v1/paystack-webhook`

If a payment shows "AMOUNT OR CURRENCY MISMATCH" in the function logs, the
order stays unpaid on purpose: check it in Paystack and the database by hand.

## Email (must be done before the public beta)

Supabase's built-in email only delivers to members of the Supabase
organisation and sends at most 2 emails an hour, so strangers cannot confirm
their sign-up. Set up custom SMTP once the company domain is ready:

1. Create an account with an email provider (for example Resend) and add the
   company domain. Add the DNS records it gives you (SPF, DKIM, and ideally
   DMARC) at the domain registrar, and wait until the provider shows the
   domain as verified.
2. Create an SMTP password / API key in the provider. Treat it as a secret:
   it goes only into the Supabase dashboard, never into `.env` or git.
3. Supabase → Authentication → Emails → SMTP Settings: turn on custom SMTP and
   enter host, port, username and password from the provider. Sender email:
   `no-reply@<domain>`, sender name: `TruTrade`.
4. Supabase → Authentication → Rate Limits: check the email limit (custom SMTP
   starts at about 30 an hour) and raise it if the provider allows.
5. Supabase → Authentication → Emails → Templates: paste
   `email-templates/confirm-signup.html` into "Confirm signup" and
   `email-templates/reset-password.html` into "Reset password". The subject
   line is in the comment at the top of each file.
6. Test: sign up with an address outside the team, confirm the email arrives
   (check spam), click the link, and run "Forgot password" once.

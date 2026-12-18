-- Manually verify a beta seller so their store and products appear in the
-- marketplace. Use until Yoti verification is live, and only after the team
-- has vetted the seller.
--
-- Run in Supabase Dashboard → SQL Editor. Replace the email below.
-- The browser can never set verification_status; only this (or the future
-- Yoti webhook) can.

-- 1. Check the account first: it must exist and be a seller.
select u.email, p.role, p.verification_status, s.name as store, s.is_active
from auth.users u
join public.profiles p on p.id = u.id
left join public.stores s on s.owner_id = u.id
where u.email = 'seller@example.com';

-- 2. Verify it.
update public.profiles p
set verification_status = 'verified'
from auth.users u
where u.id = p.id
  and u.email = 'seller@example.com'
  and p.role = 'seller'
returning u.email, p.verification_status;

-- To undo (hide the store again):
-- update public.profiles p set verification_status = 'unverified'
-- from auth.users u where u.id = p.id and u.email = 'seller@example.com';

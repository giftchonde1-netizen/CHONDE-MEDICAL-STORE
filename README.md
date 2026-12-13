# CHONDE MEDICAL STORE

A pharmacy and medical-store management dashboard built with React, Vite and Supabase.

## Current features
- Supabase authentication for staff sign-in and account creation.
- Store-scoped medicine, batch and supplier records.
- Low-stock and expiry monitoring based on database batches.
- Batch-aware dispensing through a database function that updates stock and records a sale in one transaction.
- Overview dashboard, dispensing history and basic reports.

## Supabase setup

1. Create a Supabase project at https://supabase.com/.
2. In Project Settings → API, copy the Project URL and publishable key.
3. In the project root, create a local `.env.local` file using `.env.example` as a template:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
   Vite is configured to expose these frontend-safe variables. Never use a service-role or secret key in the browser.
4. In Supabase, open SQL Editor and run the complete current `supabase/schema.sql` file from this repository. The script creates the tables, row-level security policies and atomic dispensing function. It is safe to rerun for the policies and function definitions.
5. Start the app using `npm install` and `npm run dev`.
6. Use the app's **Create account** option to register the store owner. If email confirmation is enabled, confirm the email and then sign in.
7. In Supabase → Authentication → Users, find the owner's account and copy its User UID.
8. In Supabase → SQL Editor, run the following statement to create the store and attach the owner profile. Replace the email with the exact email used to register:
   ```sql
   with new_store as (
     insert into public.stores (name, currency)
     values ('CHONDE MEDICAL STORE', 'MWK')
     returning id
   )
   update public.profiles
   set store_id = new_store.id, role = 'owner'
   from new_store
   where id = (
     select id from auth.users
     where email = 'YOUR_OWNER_EMAIL'
     limit 1
   )
   returning id as owner_user_id, store_id, role;
   ```
   Confirm the query returns one row with role `owner`. If it returns no rows, check that the owner has registered and that the email matches. Do not create duplicate stores by repeatedly running this statement.
9. Sign in to CHONDE MEDICAL STORE. The app should load the assigned store's data. Add a medicine and batch to verify that it is saved in Supabase.

## Run locally

```bash
npm install
npm run dev
```

## Important safety and operational limitations

This is an early-stage store-management application, not a validated pharmacy dispensing system. The current implementation provides store-scoped database access and basic batch dispensing, but it does not yet provide complete role-based permissions, immutable audit trails, prescription validation, controlled-medicine workflows, returns, stock receiving, backups, automated tests or a regulatory compliance review. Do not use it as the sole system for real patient records or live clinical dispensing until those controls have been implemented, independently tested and approved for the applicable local requirements. Verify all stock and transaction records before operational use.

The Supabase publishable key is intended for browser use only when Row Level Security is enabled and correctly configured. Never commit `.env.local`, database passwords, service-role keys or secret keys.


## Inventory units, expiry and damaged stock

The inventory stores quantities in the smallest sellable unit (for example, tablets or capsules) and displays the equivalent full packs plus loose single units. When adding a batch, enter the pack name, single-unit name, number of singles in one pack, full packs received, and any extra loose singles. Reorder level is also expressed in single units.

The **Expiry & Damage** page lists expired batches and records damaged or expired stock write-offs. A write-off reduces the available batch quantity and records the reason, quantity, date, and notes. Expired stock cannot be dispensed.

### Apply this update to an existing Supabase project

After updating the application code, run the migration below once in Supabase SQL Editor:

```text
supabase/migrations/20261213_inventory_units_expiry_damage.sql
```

Do not run the same migration repeatedly unless you have checked its effects. Existing batch quantities are treated as single units; existing medicines default to one unit per pack so their current quantities are preserved.

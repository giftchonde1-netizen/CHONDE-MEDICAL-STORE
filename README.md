# CHONDE MEDICAL STORE

A pharmacy and medical-store management dashboard built with React, Vite and Supabase.

## Current demo features
- Medicine inventory with batch, supplier, quantity, reorder level, expiry date and unit price.
- Add medicine records.
- Low-stock alerts and expiry monitoring.
- Basic dispensing and transaction records.
- Overview dashboard, supplier summary and basic reports.

## Supabase foundation
The repository now includes:
- Supabase JavaScript client configuration in `src/lib/supabase.js`.
- A staff sign-in and account-creation screen.
- Example environment variables in `.env.example`.
- Initial database tables and row-level security policies in `supabase/schema.sql`.

### Configure Supabase
1. Create a project at https://supabase.com/.
2. The app accepts `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the Vite-prefixed equivalents). Vite is configured to expose these frontend-safe variables.
3. Create a local `.env.local` file in the project root using `.env.example` as a template, then add your own Project URL and publishable key. Do not commit `.env.local`; it is ignored by Git.
4. In Supabase, open SQL Editor and run the complete `supabase/schema.sql` file.
5. Start the app with the commands below.
6. Create the store owner's account through the sign-up screen. In the SQL Editor, create the store and assign its returned UUID and the owner's Auth user UUID to the owner's row in `public.profiles`, following the commented example at the end of `supabase/schema.sql`.

Do not put a Supabase service-role key in the frontend or commit your real `.env` file. The anon/public key is intended for browser use when row-level security is correctly configured.

## Run locally
```bash
npm install
npm run dev
```

## Important status and limitations
Supabase authentication and the database schema are scaffolded, but the current inventory, dispensing and reporting screens still use browser local storage. The database has not yet been connected to those workflows. Staff account creation does not automatically grant store membership; the store owner must assign each profile to the correct store. Do not use this demo for real patient records or live dispensing until database workflows, role permissions, audit trails, validated prescription handling, controlled-medicine controls, backups, testing and local regulatory review are completed.

## Next development milestones
1. Connect medicine, batch, supplier and sales screens to Supabase.
2. Implement batch-aware receiving and FEFO dispensing with stock transactions.
3. Add staff roles and permissions, audit logs and reporting exports.
4. Add validation, automated tests, backup and deployment configuration.

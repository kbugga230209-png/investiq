# Archived migrations — DO NOT APPLY

- `0001_init.sql.SUPERSEDED` (stored wallets/holdings/transactions/journal/
  academy in Supabase — violates the adopted local-first architecture,
  P0-AUDIT). Kept for history only; deliberately OUTSIDE
  `supabase/migrations/` so `supabase db push` can never pick it up.

Applyable migrations live in `../migrations/` and only ever run with
explicit user approval (0002 payments, 0003 account linkage).

# TripSpend — Group Travel Expense Tracker

Production-ready React + TypeScript + Tailwind CSS + Recharts + Supabase application for managing shared group travel expenses, splitting bills, tracking budgets, calculating minimum settlements, and exporting reports.

## Features

- **Authentication & Onboarding**: Email/password Sign Up, Sign In, Password Reset, and Google OAuth powered by Supabase Auth, plus clean empty-state onboarding (no fake demo data).
- **Multi-Trip Management**: Create trips with destinations, budgets, currencies, dates, status (`active`, `completed`, `archived`), and cover images.
- **Full Expense Splitting Engine**: Equal, Custom (exact amounts), Percentage (validates 100%), and Share-based splits with per-member checkboxes, rounding reconciliation, duplicate submission guard, and receipt image uploads to Supabase Storage.
- **Group Balances & Settlements**: Automatic Paid vs. Actual Share vs. Net Balance computation, greedy minimum-transfer repayment suggestions, duplicate settlement prevention, and settlement history.
- **Search, Analytics & Reports**: Multi-filter search, 4 Recharts visualizations (Category Donut, Daily Spending Bar, Paid vs. Actual Share Bar, Cumulative Trend Area), CSV export, and print-ready summary reports.
- **Realtime Sync & Security**: Row Level Security (RLS) policies on all 9 tables, private schema helper functions, `security_invoker` summary view, secure invite join RPC, and Supabase Realtime updates.

## Local Development

```bash
npm install
npm run dev
```

## Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Run [supabase/migrations/0001_tripspend_schema.sql](supabase/migrations/0001_tripspend_schema.sql) in the Supabase SQL Editor.
3. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Optional: enable Google OAuth under **Authentication → Providers → Google** and add your deployed URL to **Redirect URLs**.

## Deployment (Vercel)

Configured via `vercel.json` with SPA rewrites, security headers, and immutable asset caching. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables, then redeploy.

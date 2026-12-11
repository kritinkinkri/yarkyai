# Yarkyai / หยากไย่ — Open Collaboration MVP

This version builds on the local Yakyai project and adds one shared Supabase graph. Visitors do not need accounts. When Supabase is configured, everyone reads and contributes to the same `nodes` and `edges` tables. Realtime subscriptions refresh other open browsers when data changes.

## Requirements
- Node.js 20.19+ or 22.12+
- npm
- A Supabase project

## Setup
1. Create a project at https://supabase.com/dashboard.
2. In Supabase SQL Editor, run the complete `supabase/schema.sql` file.
3. Copy `.env.example` to `.env.local`. In Windows PowerShell: `Copy-Item .env.example .env.local`.
4. Add your Supabase Project URL and Publishable key to `.env.local`. Never use a service-role or secret key in frontend code.
5. In this folder, run `npm install` then `npm run dev`. If PowerShell blocks npm.ps1, use `npm.cmd install` and `npm.cmd run dev`.

## Data behavior
- With Supabase configured: graph data is online and shared; changes sync to other visitors.
- Without Supabase configured: the original localStorage prototype remains available. Local changes do not sync to other devices.
- Export JSON downloads the currently loaded graph. Import and Reset are blocked in shared mode to prevent a visitor overwriting or deleting the global graph.
- Existing localStorage data is not automatically uploaded. Export it first; migration/import to the shared database should be done deliberately after reviewing duplicates.

## Important security limitation
This is a development MVP, not ready for a wide public launch. Anonymous visitors can currently insert directly through the Supabase public API. Database constraints and Row Level Security limit the allowed fields and prevent self-links/duplicates, but they do not stop spam. Before promoting the site publicly, move writes behind a server-side Supabase Edge Function, add rate limits and CAPTCHA/abuse controls, and build reporting/moderation. Never put a Supabase service-role key in React or any `VITE_` variable.

## Test shared mode
Open the site in two different browsers. Add an idea in one; the other should update without a manual refresh once Realtime is enabled. Refresh both pages and verify the data remains.

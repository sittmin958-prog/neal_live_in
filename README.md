# DeluluMumu

Next.js 14 + TypeScript + Tailwind + Supabase + Gemini BYOK novel translation workspace.

## Quick start
1. Create a Supabase project and run `supabase-schema.sql` in SQL Editor.
2. Add `.env.local` using `.env.example`. Never expose `SUPABASE_SERVICE_ROLE_KEY` in a `NEXT_PUBLIC_` variable.
3. Run `npm install && npm run dev`, or deploy directly to Vercel with the same environment variables.
4. Create the admin account in Supabase Auth using `xixi510191@gmail.com`. The auth trigger automatically assigns the `admin` role and unlimited quota.
5. Admin creates customer accounts from `/admin`. Passwords are generated automatically and can be copied once to send to customers.

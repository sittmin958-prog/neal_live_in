import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { getSupabaseAdmin, generateSecurePassword } from '@/lib/supabase-admin';
import { z } from 'zod';

async function verifyAdmin() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, status')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin' || profile?.status !== 'active') return null;
  return profile;
}

export async function GET() {
  const admin = await verifyAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const supabaseAdmin = getSupabaseAdmin();
  const [{ data: users, error: usersErr }, { data: history }] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select('id, email, role, status, novel_quota, novels_created, created_at')
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('quota_history')
      .select('id, user_id, added_quota, previous_quota, new_quota, note, created_at, profiles!quota_history_user_id_fkey(email)')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (usersErr) return NextResponse.json({ error: usersErr.message }, { status: 500 });
  return NextResponse.json({ users, history: history ?? [] });
}

const CreateSchema = z.object({
  email: z.string().email().refine((val) => val.toLowerCase().endsWith('@gmail.com'), {
    message: 'Gmail လိပ်စာ (@gmail.com) ဖြင့်သာ ဖန်တီးနိုင်ပါသည်။',
  }),
});

export async function POST(req: Request) {
  const admin = await verifyAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await req.json();
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const generatedPassword = generateSecurePassword(12);
  const supabaseAdmin = getSupabaseAdmin();

  const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: generatedPassword,
    email_confirm: true,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    user: { id: created.user.id, email },
    generatedPassword,
  });
}

const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reset_password'), userId: z.string().uuid() }),
  z.object({
    action: z.literal('update_status'),
    userId: z.string().uuid(),
    status: z.enum(['active', 'suspended', 'closed']),
  }),
  z.object({
    action: z.literal('add_quota'),
    userId: z.string().uuid(),
    addAmount: z.number().int().min(1).max(1000),
    note: z.string().optional(),
  }),
]);

export async function PATCH(req: Request) {
  const admin = await verifyAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await req.json();
  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });

  const supabaseAdmin = getSupabaseAdmin();
  const payload = parsed.data;

  if (payload.action === 'reset_password') {
    const newPassword = generateSecurePassword(12);
    const { error } = await supabaseAdmin.auth.admin.updateUserById(payload.userId, {
      password: newPassword,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ generatedPassword: newPassword });
  }

  if (payload.action === 'update_status') {
    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ status: payload.status })
      .eq('id', payload.userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  if (payload.action === 'add_quota') {
    const { data: target } = await supabaseAdmin
      .from('profiles')
      .select('novel_quota')
      .eq('id', payload.userId)
      .single();

    if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const previousQuota = target.novel_quota;
    const newQuota = previousQuota + payload.addAmount;

    const { error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update({ novel_quota: newQuota })
      .eq('id', payload.userId);

    if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 400 });

    await supabaseAdmin.from('quota_history').insert({
      user_id: payload.userId,
      admin_id: admin.id,
      added_quota: payload.addAmount,
      previous_quota: previousQuota,
      new_quota: newQuota,
      note: payload.note || 'Admin quota top-up',
    });

    return NextResponse.json({ success: true, newQuota });
  }
}

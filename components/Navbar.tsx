'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { BookOpen, Shield, LogOut, LayoutDashboard } from 'lucide-react';

export default function Navbar() {
  const router = useRouter();
  const [role, setRole] = useState<'admin' | 'customer' | null>(null);
  const [email, setEmail] = useState<string>('');

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    async function fetchProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profile) setRole(profile.role);
    }
    fetchProfile();
  }, [supabase]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <nav className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-pink-100">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/workspace" className="flex items-center gap-2 font-bold text-xl text-cyan-600">
          <BookOpen className="w-6 h-6 text-pink-500" />
          <span>DeluluMumu</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-cyan-600 px-3 py-1.5 rounded-xl hover:bg-cyan-50 transition"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Workspace</span>
          </Link>

          {role === 'admin' && (
            <Link
              href="/admin"
              className="flex items-center gap-1.5 text-sm font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-xl transition"
            >
              <Shield className="w-4 h-4" />
              <span>Admin Panel</span>
            </Link>
          )}

          {email && (
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 text-xs font-medium text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition"
              title={email}
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}

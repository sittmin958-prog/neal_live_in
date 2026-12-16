'use client';

import React, { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import { Copy, Check, UserPlus, RefreshCw, ShieldAlert, PlusCircle } from 'lucide-react';

interface UserProfile {
  id: string;
  email: string;
  role: 'admin' | 'customer';
  status: 'active' | 'suspended' | 'closed';
  novel_quota: number;
  novels_created: number;
  created_at: string;
}

interface QuotaLog {
  id: string;
  added_quota: number;
  previous_quota: number;
  new_quota: number;
  note: string;
  created_at: string;
  profiles?: { email: string };
}

export default function AdminPanelPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [history, setHistory] = useState<QuotaLog[]>([]);
  const [gmail, setGmail] = useState('');
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadData() {
    const res = await fetch('/api/admin');
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
      setHistory(data.history || []);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setCredentials(null);

    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: gmail }),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setErrorMsg(data.error || 'Account ဖန်တီးရာတွင် အမှားဖြစ်ပွားပါသည်');
      return;
    }

    setCredentials({ email: data.user.email, password: data.generatedPassword });
    setGmail('');
    loadData();
  }

  async function handleResetPassword(userId: string, email: string) {
    const res = await fetch('/api/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset_password', userId }),
    });
    const data = await res.json();
    if (res.ok) {
      setCredentials({ email, password: data.generatedPassword });
    }
  }

  async function handleStatusChange(userId: string, status: 'active' | 'suspended' | 'closed') {
    await fetch('/api/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_status', userId, status }),
    });
    loadData();
  }

  async function handleAddQuota(userId: string) {
    const amountStr = prompt('တိုးပေးလိုသော Novel Quota အရေအတွက် ထည့်ပါ (ဥပမာ - 5):', '5');
    if (!amountStr) return;
    const addAmount = parseInt(amountStr, 10);
    if (isNaN(addAmount) || addAmount <= 0) return;

    await fetch('/api/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add_quota', userId, addAmount }),
    });
    loadData();
  }

  function copyLoginDetails() {
    if (!credentials) return;
    const text = `DeluluMumu Login Details\nGmail: ${credentials.email}\nPassword: ${credentials.password}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-cyan-50/40 via-white to-pink-50/40">
      <Navbar />
      <div className="max-w-6xl mx-auto p-6 space-y-8">
        <div className="flex items-center justify-between border-b border-pink-200 pb-4">
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ShieldAlert className="text-cyan-500" /> DeluluMumu Admin Panel
          </h1>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-cyan-100">
          <h2 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-pink-500" /> Customer Account အသစ်ဖန်တီးရန်
          </h2>
          <form onSubmit={handleCreateCustomer} className="flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              required
              placeholder="customer@gmail.com"
              value={gmail}
              onChange={(e) => setGmail(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-cyan-500 hover:bg-cyan-600 text-white font-medium px-6 py-2.5 rounded-xl text-sm transition disabled:opacity-50"
            >
              {loading ? 'ဖန်တီးနေသည်...' : 'Account ဖန်တီးမည် (Auto Password)'}
            </button>
          </form>

          {errorMsg && <p className="text-red-500 text-sm mt-2">{errorMsg}</p>}

          {credentials && (
            <div className="mt-4 p-4 rounded-xl bg-pink-50 border border-pink-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-sm space-y-1">
                <p className="font-semibold text-pink-700">Login အချက်အလက် အသင့်ဖြစ်ပါပြီ (Customer ထံ ပေးပို့ရန် Copy ကူးပါ):</p>
                <p><span className="font-medium">Gmail:</span> {credentials.email}</p>
                <p><span className="font-medium">Password:</span> <code className="bg-white px-2 py-0.5 rounded border">{credentials.password}</code></p>
              </div>
              <button
                type="button"
                onClick={copyLoginDetails}
                className="flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl text-sm font-medium shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Details'}
              </button>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-cyan-100 overflow-x-auto">
          <h2 className="text-lg font-semibold text-slate-800 mb-4">Customer စာရင်းနှင့် Novel Quota စီမံခန့်ခွဲမှု</h2>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-3 px-2">Gmail</th>
                <th className="py-3 px-2">Role</th>
                <th className="py-3 px-2">Status</th>
                <th className="py-3 px-2">Usage / Quota</th>
                <th className="py-3 px-2">လက်ကျန် Quota</th>
                <th className="py-3 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const remaining = u.role === 'admin' ? '∞' : Math.max(0, u.novel_quota - u.novels_created);
                return (
                  <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-2 font-medium text-slate-800">{u.email}</td>
                    <td className="py-3 px-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${u.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-cyan-100 text-cyan-700'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <select
                        disabled={u.role === 'admin'}
                        value={u.status}
                        onChange={(e) => handleStatusChange(u.id, e.target.value as 'active' | 'suspended' | 'closed')}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                        <option value="closed">Closed</option>
                      </select>
                    </td>
                    <td className="py-3 px-2">
                      {u.role === 'admin' ? `${u.novels_created} / ∞` : `${u.novels_created} / ${u.novel_quota}`}
                    </td>
                    <td className="py-3 px-2 font-semibold text-cyan-600">{remaining}</td>
                    <td className="py-3 px-2 text-right space-x-2">
                      {u.role !== 'admin' && (
                        <>
                          <button
                            onClick={() => handleAddQuota(u.id)}
                            className="inline-flex items-center gap-1 bg-cyan-50 text-cyan-700 hover:bg-cyan-100 px-2.5 py-1 rounded-lg text-xs font-medium"
                          >
                            <PlusCircle className="w-3.5 h-3.5" /> +Quota
                          </button>
                          <button
                            onClick={() => handleResetPassword(u.id, u.email)}
                            className="inline-flex items-center gap-1 bg-pink-50 text-pink-700 hover:bg-pink-100 px-2.5 py-1 rounded-lg text-xs font-medium"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Reset PW
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-cyan-100">
          <h2 className="text-lg font-semibold text-slate-800 mb-3">Quota တိုးပေးထားသော မှတ်တမ်း (History)</h2>
          <div className="space-y-2 text-sm">
            {history.length === 0 ? (
              <p className="text-slate-400">မှတ်တမ်း မရှိသေးပါ။</p>
            ) : (
              history.map((item) => (
                <div key={item.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                  <div>
                    <span className="font-medium text-slate-700">{item.profiles?.email}</span>
                    <span className="text-slate-500 ml-2">
                      (+{item.added_quota} Novels: {item.previous_quota} → {item.new_quota})
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

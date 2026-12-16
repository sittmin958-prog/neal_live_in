'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@supabase/ssr';
import Navbar from '@/components/Navbar';
import { Plus, Trash2, BookOpen, Lock, Globe, AlertCircle, Key, FolderPlus } from 'lucide-react';

interface Profile {
  id: string;
  email: string;
  role: 'admin' | 'customer';
  novel_quota: number;
  novels_created: number;
  gemini_api_key: string | null;
}

interface Library {
  id: string;
  name: string;
}

interface Novel {
  id: string;
  author_id: string;
  title: string;
  description: string | null;
  visibility: 'public' | 'private';
  library_id: string | null;
  created_at: string;
}

export default function WorkspacePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [selectedLibrary, setSelectedLibrary] = useState<string>('all');
  const [newLibName, setNewLibName] = useState('');
  const [myNovels, setMyNovels] = useState<Novel[]>([]);
  const [publicNovels, setPublicNovels] = useState<Novel[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [novelLibraryId, setNovelLibraryId] = useState<string>('');
  const [apiKey, setApiKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const loadWorkspace = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: libs }, { data: mine }, { data: pub }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('libraries').select('id, name').eq('user_id', user.id).order('created_at', { ascending: true }),
      supabase.from('novels').select('*').eq('author_id', user.id).order('created_at', { ascending: false }),
      supabase.from('novels').select('*').eq('visibility', 'public').neq('author_id', user.id).order('created_at', { ascending: false }),
    ]);

    if (prof) {
      setProfile(prof);
      setApiKey(prof.gemini_api_key || '');
    }
    setLibraries(libs || []);
    setMyNovels(mine || []);
    setPublicNovels(pub || []);
  }, [supabase]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const isAdmin = profile?.role === 'admin';
  const remainingQuota = profile
    ? isAdmin
      ? Infinity
      : Math.max(0, profile.novel_quota - profile.novels_created)
    : 0;
  const isQuotaExhausted = !isAdmin && remainingQuota <= 0;

  async function handleSaveApiKey(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSavingKey(true);
    await supabase.from('profiles').update({ gemini_api_key: apiKey.trim() || null }).eq('id', profile.id);
    setSavingKey(false);
    alert('Gemini API Key သိမ်းဆည်းပြီးပါပြီ။');
  }

  async function handleCreateLibrary(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !newLibName.trim()) return;
    const { error } = await supabase.from('libraries').insert({
      user_id: profile.id,
      name: newLibName.trim(),
    });
    if (error) {
      alert(error.message);
      return;
    }
    setNewLibName('');
    loadWorkspace();
  }

  async function handleCreateNovel(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || isQuotaExhausted) return;
    setCreating(true);
    setErrorMsg('');

    const { error } = await supabase.from('novels').insert({
      author_id: profile.id,
      user_id: profile.id,
      title: title.trim(),
      description: description.trim() || null,
      visibility,
      is_public: visibility === 'public',
      library_id: novelLibraryId || null,
    });

    setCreating(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setTitle('');
    setDescription('');
    loadWorkspace();
  }

  async function handleDeleteNovel(novelId: string, novelTitle: string) {
    const confirmed = confirm(
      `"${novelTitle}" ကို ဖျက်မှာ သေချာပါသလား?\n(သတိပြုရန်: Novel ဖျက်လိုက်သော်လည်း အသုံးပြုပြီးသား Quota ပြန်လည်ရရှိမည် မဟုတ်ပါ)`
    );
    if (!confirmed) return;

    const { error } = await supabase.from('novels').delete().eq('id', novelId);
    if (error) {
      alert(error.message);
      return;
    }
    loadWorkspace();
  }

  const filteredMyNovels = selectedLibrary === 'all'
    ? myNovels
    : myNovels.filter((n) => n.library_id === selectedLibrary);

  return (
    <div className="min-h-screen bg-gradient-to-b from-cyan-50/50 via-white to-pink-50/40">
      <Navbar />

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-cyan-100 shadow-sm">
            <p className="text-xs font-medium text-slate-400 uppercase">Novel Creation Quota</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">
              {isAdmin ? (
                <span className="text-purple-600">Unlimited (∞)</span>
              ) : (
                <>
                  လက်ကျန် <span className="text-cyan-600">{remainingQuota}</span> ပုဒ်
                  <span className="text-xs font-normal text-slate-400 ml-2">
                    (အသုံးပြုပြီး {profile?.novels_created ?? 0} / {profile?.novel_quota ?? 5})
                  </span>
                </>
              )}
            </p>
            <p className="text-xs text-slate-400 mt-1">Novel ၁ ပုဒ်လျှင် Chapter 500 အထိ • Custom Libraries ({libraries.length}/20)</p>
          </div>

          <form onSubmit={handleSaveApiKey} className="bg-white rounded-2xl p-5 border border-pink-100 shadow-sm space-y-2">
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-pink-500" />
              <span>Personal Gemini API Key (ဘာသာပြန်ရန်)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingKey}
                className="bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl text-xs font-semibold transition"
              >
                {savingKey ? 'Saving...' : 'Save Key'}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-cyan-100 shadow-sm">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5 text-cyan-500" /> Novel အသစ်ဖန်တီးရန်
          </h2>

          {isQuotaExhausted ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">သင်၏ Novel Quota ပြည့်သွားပါပြီ ({profile?.novels_created}/{profile?.novel_quota})။</p>
                <p className="text-xs mt-1">Novel အသစ် ထပ်မံဖန်တီးလိုပါက Admin ထံ ဆက်သွယ်၍ Quota တိုးပေးရန် တောင်းဆိုပါ။</p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateNovel} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Novel ခေါင်းစဉ်"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="md:col-span-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
                />
                <select
                  value={novelLibraryId}
                  onChange={(e) => setNovelLibraryId(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">No Library</option>
                  {libraries.map((lib) => (
                    <option key={lib.id} value={lib.id}>{lib.name}</option>
                  ))}
                </select>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'private' | 'public')}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="private">Private (မိမိသာ မြင်ရမည်)</option>
                  <option value="public">Public (Login ဝင်သူများ ဖတ်နိုင်မည်)</option>
                </select>
              </div>

              <textarea
                rows={2}
                placeholder="အကျဉ်းချုပ် (Optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm focus:border-cyan-400 focus:outline-none"
              />

              {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}

              <button
                type="submit"
                disabled={creating}
                className="bg-cyan-500 hover:bg-cyan-600 text-white font-semibold px-6 py-2.5 rounded-xl text-sm transition disabled:opacity-50"
              >
                {creating ? 'ဖန်တီးနေသည်...' : 'Novel ဖန်တီးမည် (Quota 1 ခု အသုံးပြုမည်)'}
              </button>
            </form>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedLibrary('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                selectedLibrary === 'all' ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              All ({myNovels.length})
            </button>
            {libraries.map((lib) => (
              <button
                key={lib.id}
                onClick={() => setSelectedLibrary(lib.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  selectedLibrary === lib.id ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lib.name}
              </button>
            ))}
          </div>

          {libraries.length < 20 && (
            <form onSubmit={handleCreateLibrary} className="flex gap-2">
              <input
                type="text"
                placeholder="Library အသစ်..."
                value={newLibName}
                onChange={(e) => setNewLibName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button type="submit" className="inline-flex items-center gap-1 bg-pink-50 text-pink-600 px-3 py-1.5 rounded-xl text-xs font-medium">
                <FolderPlus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-800">ကျွန်ုပ်၏ Novel များ ({filteredMyNovels.length})</h2>
          {filteredMyNovels.length === 0 ? (
            <p className="text-sm text-slate-400 bg-white p-8 rounded-2xl border border-slate-100 text-center">
              Novel မရှိသေးပါ။
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMyNovels.map((novel) => (
                <div key={novel.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-medium ${novel.visibility === 'public' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {novel.visibility === 'public' ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {novel.visibility === 'public' ? 'Public' : 'Private'}
                      </span>
                      <button
                        onClick={() => handleDeleteNovel(novel.id, novel.title)}
                        className="text-slate-400 hover:text-red-500 p-1 rounded-lg transition"
                        title="Delete Novel (Quota ပြန်မရပါ)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <h3 className="font-bold text-slate-800 line-clamp-1">{novel.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{novel.description || 'အကျဉ်းချုပ် မရှိပါ'}</p>
                  </div>

                  <Link
                    href={`/novel/${novel.id}`}
                    className="w-full text-center bg-cyan-50 hover:bg-cyan-100 text-cyan-700 font-semibold py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Translation Workspace ဖွင့်မည်</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4 pt-4 border-t border-pink-100">
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Globe className="w-5 h-5 text-pink-500" /> Public Novels (Read-Only ဖတ်ရှုရန်)
          </h2>
          {publicNovels.length === 0 ? (
            <p className="text-sm text-slate-400 bg-white p-6 rounded-2xl border border-slate-100 text-center">
              အခြားသူများ တင်ထားသော Public Novel မရှိသေးပါ။
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publicNovels.map((novel) => (
                <div key={novel.id} className="bg-white rounded-2xl p-5 border border-pink-100 shadow-sm flex flex-col justify-between space-y-4">
                  <div>
                    <span className="inline-block text-xs bg-pink-50 text-pink-600 px-2.5 py-0.5 rounded-full font-medium mb-2">
                      Public Read-Only
                    </span>
                    <h3 className="font-bold text-slate-800 line-clamp-1">{novel.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{novel.description || 'အကျဉ်းချုပ် မရှိပါ'}</p>
                  </div>

                  <Link
                    href={`/novel/${novel.id}`}
                    className="w-full text-center bg-pink-500 hover:bg-pink-600 text-white font-semibold py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>စတင်ဖတ်ရှုမည် (Read-Only)</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import Navbar from '@/components/Navbar';
import {
  Sparkles, CheckCircle2, Save, Plus, Lock, History,
  BookMarked, Brain, Globe, Eye
} from 'lucide-react';

interface Novel {
  id: string;
  author_id: string;
  title: string;
  description: string | null;
  visibility: 'public' | 'private';
  context_memory: string;
}

interface Chapter {
  id: string;
  chapter_number: number;
  title: string;
  source_text: string;
  translated_text: string;
}

interface TermLock {
  id: string;
  source_term: string;
  target_term: string;
}

interface TranslationMemoryItem {
  id: string;
  source_text: string;
  target_text: string;
}

interface ChapterVersion {
  id: string;
  source_text: string;
  translated_text: string;
  label: string | null;
  created_at: string;
}

export default function NovelDetailPage() {
  const params = useParams();
  const novelId = params.id as string;

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [novel, setNovel] = useState<Novel | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [chapterNum, setChapterNum] = useState<number>(1);
  const [chapterTitle, setChapterTitle] = useState<string>('');
  const [sourceText, setSourceText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');

  const [terms, setTerms] = useState<TermLock[]>([]);
  const [newSourceTerm, setNewSourceTerm] = useState('');
  const [newTargetTerm, setNewTargetTerm] = useState('');

  const [memories, setMemories] = useState<TranslationMemoryItem[]>([]);
  const [newMemSource, setNewMemSource] = useState('');
  const [newMemTarget, setNewMemTarget] = useState('');

  const [contextMemory, setContextMemory] = useState('');
  const [versions, setVersions] = useState<ChapterVersion[]>([]);
  const [proofreadIssues, setProofreadIssues] = useState<string[]>([]);

  const [translating, setTranslating] = useState(false);
  const [proofreading, setProofreading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'terms' | 'memory' | 'context' | 'versions'>('terms');

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const isOwner = Boolean(novel && currentUserId && novel.author_id === currentUserId);

  const loadVersions = useCallback(async (chapId: string) => {
    if (!chapId) {
      setVersions([]);
      return;
    }
    const { data } = await supabase
      .from('chapter_versions')
      .select('id, source_text, translated_text, label, created_at')
      .eq('chapter_id', chapId)
      .order('created_at', { ascending: false })
      .limit(20);
    setVersions(data || []);
  }, [supabase]);

  const loadNovelData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) setCurrentUserId(user.id);

    const [{ data: nov }, { data: chaps }] = await Promise.all([
      supabase.from('novels').select('*').eq('id', novelId).single(),
      supabase.from('chapters').select('*').eq('novel_id', novelId).order('chapter_number', { ascending: true }),
    ]);

    if (nov) {
      setNovel(nov);
      setContextMemory(nov.context_memory || '');

      if (user && nov.author_id === user.id) {
        const [{ data: t }, { data: m }] = await Promise.all([
          supabase.from('term_locks').select('*').eq('novel_id', novelId).order('created_at', { ascending: false }),
          supabase.from('translation_memory').select('*').eq('novel_id', novelId).order('created_at', { ascending: false }),
        ]);
        setTerms(t || []);
        setMemories(m || []);
      }
    }

    if (chaps && chaps.length > 0) {
      setChapters(chaps);
      const first = chaps[0];
      setActiveChapterId(first.id);
      setChapterNum(first.chapter_number);
      setChapterTitle(first.title);
      setSourceText(first.source_text);
      setTranslatedText(first.translated_text);
      if (user && nov?.author_id === user.id) {
        loadVersions(first.id);
      }
    } else {
      setChapters([]);
      setChapterNum(1);
    }
  }, [novelId, supabase, loadVersions]);

  useEffect(() => {
    loadNovelData();
  }, [loadNovelData]);

  function selectChapter(c: Chapter) {
    setActiveChapterId(c.id);
    setChapterNum(c.chapter_number);
    setChapterTitle(c.title);
    setSourceText(c.source_text);
    setTranslatedText(c.translated_text);
    setProofreadIssues([]);
    if (isOwner) loadVersions(c.id);
  }

  function startNewChapter() {
    if (chapters.length >= 500) {
      alert('Novel ၁ ပုဒ်လျှင် အများဆုံး Chapter 500 သာ ထည့်သွင်းနိုင်ပါသည်။');
      return;
    }
    const nextNum = chapters.length > 0 ? Math.max(...chapters.map((c) => c.chapter_number)) + 1 : 1;
    setActiveChapterId('');
    setChapterNum(nextNum);
    setChapterTitle(`Chapter ${nextNum}`);
    setSourceText('');
    setTranslatedText('');
    setVersions([]);
    setProofreadIssues([]);
  }

  async function handleTranslate() {
    if (!isOwner || !sourceText.trim()) return;
    setTranslating(true);
    setProofreadIssues([]);

    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ novelId, sourceText }),
    });
    const data = await res.json();
    setTranslating(false);

    if (!res.ok) {
      alert(data.error || 'Translation failed');
      return;
    }
    setTranslatedText(data.translatedText);
  }

  async function handleProofread() {
    if (!isOwner || !translatedText.trim()) return;
    setProofreading(true);

    const res = await fetch('/api/proofread', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceText, translatedText }),
    });
    const data = await res.json();
    setProofreading(false);

    if (!res.ok) {
      alert(data.error || 'Proofread failed');
      return;
    }
    setTranslatedText(data.correctedText);
    setProofreadIssues(data.issues || []);
  }

  async function handleSaveChapter() {
    if (!isOwner) return;
    setSaving(true);

    let savedId = activeChapterId;
    if (activeChapterId) {
      const { error } = await supabase
        .from('chapters')
        .update({
          chapter_number: chapterNum,
          title: chapterTitle,
          source_text: sourceText,
          translated_text: translatedText,
          updated_at: new Date().toISOString(),
        })
        .eq('id', activeChapterId);

      if (error) {
        setSaving(false);
        alert(error.message);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from('chapters')
        .insert({
          novel_id: novelId,
          chapter_number: chapterNum,
          title: chapterTitle,
          source_text: sourceText,
          translated_text: translatedText,
        })
        .select()
        .single();

      if (error) {
        setSaving(false);
        alert(error.message);
        return;
      }
      savedId = data.id;
      setActiveChapterId(savedId);
    }

    if (savedId) {
      await supabase.from('chapter_versions').insert({
        chapter_id: savedId,
        source_text: sourceText,
        translated_text: translatedText,
        label: `Saved Ch.${chapterNum}`,
        created_by: currentUserId,
      });
      loadVersions(savedId);
    }

    const { data: refreshed } = await supabase
      .from('chapters')
      .select('*')
      .eq('novel_id', novelId)
      .order('chapter_number', { ascending: true });
    setChapters(refreshed || []);

    setSaving(false);
    alert('Chapter နှင့် Version History သိမ်းဆည်းပြီးပါပြီ။');
  }

  async function handleAddTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner || !newSourceTerm.trim() || !newTargetTerm.trim()) return;
    const { error } = await supabase.from('term_locks').upsert({
      novel_id: novelId,
      source_term: newSourceTerm.trim(),
      target_term: newTargetTerm.trim(),
    }, { onConflict: 'novel_id,source_term' });

    if (error) return alert(error.message);
    setNewSourceTerm('');
    setNewTargetTerm('');
    const { data } = await supabase.from('term_locks').select('*').eq('novel_id', novelId).order('created_at', { ascending: false });
    setTerms(data || []);
  }

  async function handleAddMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner || !newMemSource.trim() || !newMemTarget.trim()) return;
    const { error } = await supabase.from('translation_memory').insert({
      novel_id: novelId,
      source_text: newMemSource.trim(),
      target_text: newMemTarget.trim(),
      approved: true,
    });
    if (error) return alert(error.message);
    setNewMemSource('');
    setNewMemTarget('');
    const { data } = await supabase.from('translation_memory').select('*').eq('novel_id', novelId).order('created_at', { ascending: false });
    setMemories(data || []);
  }

  async function handleSaveContext() {
    if (!isOwner) return;
    await supabase.from('novels').update({ context_memory: contextMemory }).eq('id', novelId);
    alert('Chapter Context Memory သိမ်းဆည်းပြီးပါပြီ။');
  }

  async function handleToggleVisibility() {
    if (!isOwner || !novel) return;
    const nextVis = novel.visibility === 'public' ? 'private' : 'public';
    const { error } = await supabase
      .from('novels')
      .update({ visibility: nextVis, is_public: nextVis === 'public' })
      .eq('id', novelId);
    if (!error) setNovel({ ...novel, visibility: nextVis });
  }

  if (!novel) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="p-8 text-center text-slate-400">Loading Novel...</div>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="max-w-4xl mx-auto p-6 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-pink-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 bg-pink-50 px-2.5 py-0.5 rounded-full mb-1">
                <Eye className="w-3.5 h-3.5" /> Public Read-Only Mode
              </span>
              <h1 className="text-xl font-bold text-slate-800">{novel.title}</h1>
            </div>

            {chapters.length > 0 && (
              <select
                value={activeChapterId}
                onChange={(e) => {
                  const found = chapters.find((c) => c.id === e.target.value);
                  if (found) selectChapter(found);
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Chapter {c.chapter_number}: {c.title || 'Untitled'}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm min-h-[450px]">
            {chapters.length === 0 ? (
              <p className="text-slate-400 text-sm">ဤ Novel တွင် Chapter မရှိသေးပါ။</p>
            ) : (
              <article className="space-y-4">
                <h2 className="text-lg font-bold text-slate-800 border-b pb-3">
                  Chapter {chapterNum} — {chapterTitle}
                </h2>
                <div className="whitespace-pre-wrap leading-8 text-slate-700 text-base">
                  {translatedText || 'ဘာသာပြန်စာသား မရှိသေးပါ။'}
                </div>
              </article>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-cyan-50/40 via-white to-pink-50/30">
      <Navbar />

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="bg-white rounded-2xl p-4 border border-cyan-100 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-800">{novel.title}</h1>
            <p className="text-xs text-slate-400">Chapters: {chapters.length} / 500</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleVisibility}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                novel.visibility === 'public'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {novel.visibility === 'public' ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {novel.visibility === 'public' ? 'Public (Click to Make Private)' : 'Private (Click to Make Public)'}
            </button>

            <button
              onClick={startNewChapter}
              className="inline-flex items-center gap-1 bg-pink-500 hover:bg-pink-600 text-white px-3 py-1.5 rounded-xl text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> New Chapter
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={activeChapterId}
            onChange={(e) => {
              const found = chapters.find((c) => c.id === e.target.value);
              if (found) selectChapter(found);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">-- New Unsaved Chapter --</option>
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                Ch.{c.chapter_number}: {c.title}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            max={500}
            value={chapterNum}
            onChange={(e) => setChapterNum(parseInt(e.target.value, 10) || 1)}
            placeholder="Chapter #"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />

          <input
            type="text"
            value={chapterTitle}
            onChange={(e) => setChapterTitle(e.target.value)}
            placeholder="Chapter ခေါင်းစဉ်"
            className="md:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-cyan-100 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 uppercase">Source Text ({sourceText.length} chars)</span>
              <button
                onClick={handleTranslate}
                disabled={translating}
                className="inline-flex items-center gap-1.5 bg-cyan-500 hover:bg-cyan-600 text-white px-4 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {translating ? 'Translating...' : 'Gemini Translate'}
              </button>
            </div>
            <textarea
              rows={16}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="မူရင်းစာသား (English / Chinese) ကို ဒီနေရာတွင် ထည့်ပါ..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-7 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="bg-white rounded-2xl p-4 border border-pink-100 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-600 uppercase">Burmese Translation</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleProofread}
                  disabled={proofreading}
                  className="inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-3 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {proofreading ? 'Checking...' : 'Proofread'}
                </button>
                <button
                  onClick={handleSaveChapter}
                  disabled={saving}
                  className="inline-flex items-center gap-1 bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Chapter'}
                </button>
              </div>
            </div>
            <textarea
              rows={16}
              value={translatedText}
              onChange={(e) => setTranslatedText(e.target.value)}
              placeholder="မြန်မာဘာသာပြန် စာသား..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-7 focus:border-pink-400 focus:outline-none"
            />
          </div>
        </div>

        {proofreadIssues.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-700 space-y-1">
            <p className="font-bold">Proofread ပြင်ဆင်ပြီးသော အချက်များ:</p>
            <ul className="list-disc pl-5">
              {proofreadIssues.map((issue, idx) => <li key={idx}>{issue}</li>)}
            </ul>
          </div>
        )}

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap gap-2 border-b pb-3">
            <button
              onClick={() => setActiveTab('terms')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${activeTab === 'terms' ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              <Lock className="w-3.5 h-3.5" /> Term Lock ({terms.length})
            </button>
            <button
              onClick={() => setActiveTab('memory')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${activeTab === 'memory' ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              <BookMarked className="w-3.5 h-3.5" /> Translation Memory ({memories.length})
            </button>
            <button
              onClick={() => setActiveTab('context')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${activeTab === 'context' ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              <Brain className="w-3.5 h-3.5" /> Chapter Context Memory
            </button>
            <button
              onClick={() => setActiveTab('versions')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${activeTab === 'versions' ? 'bg-cyan-500 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              <History className="w-3.5 h-3.5" /> Version History ({versions.length})
            </button>
          </div>

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <form onSubmit={handleAddTerm} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="မူရင်းနာမည် / စကားလုံး (ဥပမာ - Wei Wuxian)"
                  value={newSourceTerm}
                  onChange={(e) => setNewSourceTerm(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="မြန်မာလို သတ်မှတ်ချက် (ဥပမာ - ဝေ့ဝူရှန့်)"
                  value={newTargetTerm}
                  onChange={(e) => setNewTargetTerm(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button type="submit" className="bg-cyan-500 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                  Lock Term
                </button>
              </form>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {terms.map((t) => (
                  <div key={t.id} className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl text-xs border">
                    <span><b>{t.source_term}</b> → {t.target_term}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'memory' && (
            <div className="space-y-4">
              <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Source Phrase"
                  value={newMemSource}
                  onChange={(e) => setNewMemSource(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Burmese Translation"
                  value={newMemTarget}
                  onChange={(e) => setNewMemTarget(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button type="submit" className="bg-pink-500 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                  Save Memory
                </button>
              </form>
              <div className="space-y-1.5 text-xs">
                {memories.map((m) => (
                  <div key={m.id} className="bg-slate-50 p-2.5 rounded-xl border">
                    <b>{m.source_text}</b> → {m.target_text}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'context' && (
            <div className="space-y-3">
              <textarea
                rows={4}
                value={contextMemory}
                onChange={(e) => setContextMemory(e.target.value)}
                placeholder="ဇာတ်ကြောင်းအကျဉ်းနှင့် ဇာတ်ကောင်ဆက်ဆံရေး မှတ်စုများ (Gemini ဘာသာပြန်ရာတွင် အထောက်အကူပြုရန်)..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
              <button onClick={handleSaveContext} className="bg-cyan-500 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                Save Context Memory
              </button>
            </div>
          )}

          {activeTab === 'versions' && (
            <div className="space-y-2 text-xs">
              {versions.length === 0 ? (
                <p className="text-slate-400">Version History မရှိသေးပါ။ Chapter ကို Save လုပ်တိုင်း Version အသစ် သိမ်းပေးပါမည်။</p>
              ) : (
                versions.map((v) => (
                  <div key={v.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border">
                    <div>
                      <span className="font-semibold">{v.label || 'Snapshot'}</span>
                      <span className="text-slate-400 ml-2">{new Date(v.created_at).toLocaleString()}</span>
                    </div>
                    <button
                      onClick={() => {
                        setSourceText(v.source_text);
                        setTranslatedText(v.translated_text);
                      }}
                      className="text-cyan-600 font-semibold hover:underline"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

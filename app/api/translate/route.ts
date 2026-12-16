import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

function chunkText(text: string, maxChars = 6000): string[] {
  const paragraphs = text.split(/\n+/);
  const chunks: string[] = [];
  let current = '';

  for (const p of paragraphs) {
    if ((current + '\n' + p).length > maxChars && current.trim()) {
      chunks.push(current.trim());
      current = p;
    } else {
      current = current ? `${current}\n${p}` : p;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [text];
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: profile } = await supabase
      .from('profiles')
      .select('gemini_api_key, status')
      .eq('id', user.id)
      .single();

    if (!profile || profile.status !== 'active') {
      return NextResponse.json({ error: 'Account is not active' }, { status: 403 });
    }
    if (!profile.gemini_api_key) {
      return NextResponse.json({ error: 'Workspace တွင် Gemini API Key ဦးစွာ ထည့်သွင်းပါ။' }, { status: 400 });
    }

    const { novelId, sourceText } = await req.json();
    if (!sourceText?.trim()) {
      return NextResponse.json({ error: 'ဘာသာပြန်ရန် စာသားထည့်ပါ။' }, { status: 400 });
    }

    const [{ data: novel }, { data: terms }, { data: memories }] = await Promise.all([
      supabase.from('novels').select('context_memory').eq('id', novelId).single(),
      supabase.from('term_locks').select('source_term, target_term').eq('novel_id', novelId),
      supabase.from('translation_memory').select('source_text, target_text').eq('novel_id', novelId).eq('approved', true).limit(30),
    ]);

    const termBlock = (terms || []).map((t) => `- "${t.source_term}" => "${t.target_term}"`).join('\n');
    const memoryBlock = (memories || []).map((m) => `- "${m.source_text}" => "${m.target_text}"`).join('\n');
    const contextBlock = novel?.context_memory || '';

    const chunks = chunkText(sourceText, 6500);
    const translatedChunks: string[] = [];
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

    for (const chunk of chunks) {
      const prompt = `You are a professional literary translator translating web novels into natural, expressive, emotional Burmese (မြန်မာစာ).
Rules:
1. Preserve paragraph breaks and formatting accurately.
2. Strictly follow all Locked Terms below.
3. Maintain consistency with Story Context Memory and Translation Memory.
4. Output ONLY the Burmese translation without explanations or notes.

${contextBlock ? `[Story Context Memory]:\n${contextBlock}\n` : ''}
${termBlock ? `[Locked Terms - MUST USE EXACTLY]:\n${termBlock}\n` : ''}
${memoryBlock ? `[Translation Memory]:\n${memoryBlock}\n` : ''}

[Source Text]:
${chunk}`;

      let chunkResult = '';
      let lastError = '';

      for (const model of models) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(profile.gemini_api_key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4 },
            }),
          }
        );

        const json = await res.json();
        if (res.ok && json?.candidates?.[0]?.content?.parts?.[0]?.text) {
          chunkResult = json.candidates[0].content.parts[0].text.trim();
          break;
        }
        lastError = json?.error?.message || `HTTP ${res.status}`;
      }

      if (!chunkResult) {
        return NextResponse.json({ error: `Gemini API Error: ${lastError}` }, { status: 502 });
      }
      translatedChunks.push(chunkResult);
    }

    return NextResponse.json({ translatedText: translatedChunks.join('\n\n') });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Translation failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

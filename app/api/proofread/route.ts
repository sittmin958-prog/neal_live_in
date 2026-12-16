import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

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
      .select('gemini_api_key')
      .eq('id', user.id)
      .single();

    if (!profile?.gemini_api_key) {
      return NextResponse.json({ error: 'Gemini API Key မရှိသေးပါ။' }, { status: 400 });
    }

    const { sourceText, translatedText } = await req.json();

    const prompt = `You are a strict Burmese novel proofreader.
Compare the Source Text and Burmese Translation below:
1. Fix Burmese spelling typos, awkward phrasing, and any untranslated foreign words (English/Chinese characters accidentally left behind).
2. Return a JSON object with exact keys:
   - "correctedText": the polished Burmese text
   - "issues": an array of strings listing fixed typos or foreign words found.
Return valid JSON only.

[Source Text]:
${sourceText || '(None)'}

[Burmese Translation]:
${translatedText}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(profile.gemini_api_key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      }
    );

    const json = await res.json();
    const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) {
      return NextResponse.json({ error: json?.error?.message || 'Proofread failed' }, { status: 502 });
    }

    const parsed = JSON.parse(raw);
    return NextResponse.json({
      correctedText: parsed.correctedText || translatedText,
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Proofread error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

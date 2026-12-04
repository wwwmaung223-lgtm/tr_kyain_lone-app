// Dedicated Cloudflare Pages Function for instruction-driven worksheet operations.
// This endpoint is intentionally separate from /api/generate-quiz so worksheet
// transformations cannot alter the existing quiz-generation workflow.
const API = 'https://generativelanguage.googleapis.com/v1beta';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

async function verifyTeacher(env, token) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL || 'https://esoekjjwsbtuyjkrbnam.supabase.co';
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_WE3HWB-BDEor5QgfPpoNxg_K8PLd6_T';
  if (!url || !key || typeof token !== 'string' || !token) return false;
  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return false;
    const user = await response.json().catch(() => null);
    return Boolean(user?.id && user?.email);
  } catch {
    return false;
  }
}

function parseModelJson(raw) {
  const text = String(raw || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('AI က စာရွက်ရလဒ်ကို ဖွဲ့စည်းပုံမှန်ကန်စွာ မထုတ်ပေးနိုင်ပါ။');
  const candidate = text.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    // Escape raw line breaks inside JSON strings without changing other content.
    let output = '';
    let inString = false;
    let escaped = false;
    for (const char of candidate) {
      if (inString) {
        if (escaped) { output += char; escaped = false; }
        else if (char === '\\') { output += char; escaped = true; }
        else if (char === '"') { output += char; inString = false; }
        else if (char === '\n') output += '\\n';
        else if (char === '\r') output += '\\r';
        else if (char === '\t') output += '\\t';
        else output += char;
      } else {
        output += char;
        if (char === '"') inString = true;
      }
    }
    try { return JSON.parse(output); }
    catch { throw new Error('AI ပြန်ပေးတဲ့ JSON ကို ဖတ်မရပါ။ ထပ်စမ်းပါ။'); }
  }
}

function makePrompt(instruction) {
  return [
    'You are a specialist worksheet OCR and document-transformation assistant for school teachers.',
    'The uploaded image or PDF is the only source of truth.',
    'The teacher instruction is the requested operation. Carry it out on the uploaded source, not on an imagined or generic worksheet.',
    '',
    'NON-NEGOTIABLE RULES:',
    '1. Read all visible pages and sections in their original reading order.',
    '2. Preserve original question wording, numbering, section headings, question types, mathematical notation, units, names and language unless the teacher explicitly asks to change them.',
    '3. Never convert fill-in-the-blank, matching, true/false, calculation, diagram, word-search, rearrangement, comprehension or written-response questions into MCQs unless explicitly requested.',
    '4. If the teacher asks to hide/remove answers, remove only answer content, answer keys, ticks, circled choices, worked solutions or filled-in responses. Keep every question, instruction, option, diagram reference and section in place.',
    '5. If the teacher asks to solve or provide answers, solve only questions visible in the source. Verify calculations and keep the original numbering and section structure.',
    '6. If the teacher asks to create similar questions, use the source level, skills and formats, but clearly distinguish newly created questions from transcribed source questions.',
    '7. Do not invent unreadable words, numbers, formulas, answer choices or diagrams. Record uncertain portions in uncertainParts with page/section/question references.',
    '8. Preserve the source language. Translate only when the teacher explicitly requests translation.',
    '9. Follow the teacher instruction narrowly. Do not add extra exercises, explanations, answer keys or sections that were not requested.',
    '10. Output the transformed worksheet as plain text with clear headings and original numbering. Keep line breaks and mathematical expressions readable.',
    '',
    'TEACHER INSTRUCTION:',
    String(instruction || '').trim().slice(0, 3000) || 'Transcribe the worksheet faithfully, preserving all question types and section order.',
    '',
    'Return only valid JSON using this exact shape:',
    '{"title":"short title","document":"complete transformed worksheet text","uncertainParts":[{"location":"section/question/page","text":"what could not be read"}],"operationSummary":"one short sentence describing the requested operation"}',
    'Do not wrap JSON in markdown fences.'
  ].join('\n');
}

async function callGemini(key, mimeType, base64Data, prompt) {
  const modelsResponse = await fetch(`${API}/models?pageSize=200`, {
    headers: { 'x-goog-api-key': key },
    signal: AbortSignal.timeout(6000)
  });
  const modelsData = await modelsResponse.json().catch(() => ({}));
  const candidates = (modelsData.models || [])
    .filter(model => /flash/i.test(model.name) && (model.supportedGenerationMethods || []).includes('generateContent') && !/(audio|embedding|imagen|veo|gemma)/i.test(model.name))
    .map(model => model.name.startsWith('models/') ? model.name.slice(7) : model.name);
  if (!candidates.length) throw new Error(modelsData.error?.message || 'Gemini Flash model မရနိုင်ပါ။');
  let lastError;
  for (const model of candidates.slice(0, 3)) {
    try {
      const response = await fetch(`${API}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64Data } }
          ] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.05, maxOutputTokens: 8192 }
        }),
        signal: AbortSignal.timeout(50000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error?.message || `Gemini HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }
      const output = (data.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('');
      if (!output) throw new Error('Gemini က အဖြေဗလာ ပြန်ပေးပါတယ်။');
      return parseModelJson(output);
    } catch (error) {
      lastError = error;
      if (error.status && ![429, 500, 502, 503, 504].includes(error.status)) continue;
    }
  }
  throw lastError || new Error('Gemini worksheet processing failed.');
}

async function callWorkersAI(ai, mimeType, base64Data, prompt) {
  if (!ai || typeof ai.run !== 'function') throw new Error('Workers AI binding မချိတ်ရသေးပါ။');
  if (mimeType === 'application/pdf') throw new Error('PDF ကို Gemini provider ဖြင့် ဆက်လက်လုပ်ဆောင်ပါမည်။');
  const dataUrl = `data:${mimeType};base64,${base64Data}`;
  const models = ['@cf/meta/llama-3.2-11b-vision-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct'];
  let lastError;
  for (const model of models) {
    try {
      const result = await ai.run(model, {
        messages: [{ role: 'user', content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: dataUrl } }
        ] }],
        temperature: 0.05,
        max_tokens: 8192
      });
      const output = result?.response || result?.result?.response || '';
      if (!output) throw new Error(`Cloudflare AI ${model} က အဖြေဗလာ ပြန်ပေးပါတယ်။`);
      return parseModelJson(output);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('Cloudflare Workers AI မအောင်မြင်ပါ။');
}

export async function onRequest({ request, env }) {
  if (request.method === 'GET') return json({
    success: true,
    service: 'worksheet-assistant',
    providers: { cloudflare: Boolean(env.AI), gemini: Boolean(env.GEMINI_API_KEY || env.GEMINI_APT_KEY) }
  });
  if (request.method !== 'POST') return json({ success: false, error: 'POST only' }, 405);

  let body;
  try { body = await request.json(); }
  catch { return json({ success: false, error: 'ပို့လိုက်တဲ့အချက်အလက်ကို ဖတ်မရပါ။' }, 400); }

  const { base64Data, mimeType, instruction = '', accessToken } = body || {};
  if (!(await verifyTeacher(env, accessToken))) return json({ success: false, error: 'ဆရာ/ဆရာမ အကောင့် အတည်မပြုနိုင်ပါ။ ပြန်ဝင်ပြီး ထပ်စမ်းပါ။' }, 401);
  if (!base64Data || typeof base64Data !== 'string') return json({ success: false, error: 'ပုံ သို့မဟုတ် PDF ဖိုင် မပါလာပါ။' }, 400);
  if (base64Data.length > 4_200_000) return json({ success: false, error: 'ဖိုင်အရွယ်အစား 3MB အောက်ဖြစ်အောင် လျှော့ပါ။' }, 413);
  if (!ALLOWED.includes(mimeType)) return json({ success: false, error: 'JPEG, PNG, WebP သို့မဟုတ် PDF ဖိုင်သာ တင်နိုင်ပါတယ်။' }, 400);
  if (typeof instruction !== 'string' || instruction.length > 3000) return json({ success: false, error: 'ညွှန်ကြားချက်ကို စာလုံး ၃၀၀၀ အောက်ထားပါ။' }, 400);

  const prompt = makePrompt(instruction);
  const providers = [];
  if (mimeType !== 'application/pdf' && env.AI) providers.push(() => callWorkersAI(env.AI, mimeType, base64Data, prompt));
  const geminiKey = env.GEMINI_API_KEY || env.GEMINI_APT_KEY;
  if (geminiKey) providers.push(() => callGemini(geminiKey, mimeType, base64Data, prompt));

  let result;
  let lastError;
  for (const run of providers) {
    try { result = await run(); break; }
    catch (error) { lastError = error; }
  }
  if (!result) return json({
    success: false,
    error: lastError?.name === 'TimeoutError' || lastError?.name === 'AbortError'
      ? 'AI က အချိန်မီ မတုံ့ပြန်နိုင်ပါ။ ပိုကြည်လင်တဲ့ပုံ သို့မဟုတ် စာမျက်နှာတစ်မျက်နှာချင်း တင်ပါ။'
      : `Worksheet AI မအောင်မြင်ပါ: ${lastError?.message || 'AI provider မရနိုင်ပါ။'}`
  }, 502);

  const document = String(result.document || '').trim();
  if (!document) return json({ success: false, error: 'ဖိုင်ထဲက စာသားကို ဖတ်မရပါ။ ပိုကြည်လင်တဲ့ပုံဖြင့် ထပ်စမ်းပါ။', uncertainParts: result.uncertainParts || [] }, 422);
  const uncertainParts = Array.isArray(result.uncertainParts) ? result.uncertainParts.slice(0, 100) : [];
  return json({
    success: true,
    title: String(result.title || 'Worksheet AI Result').slice(0, 160),
    document,
    operationSummary: String(result.operationSummary || '').slice(0, 300),
    uncertainParts,
    diagnostics: { outputCharacters: document.length, uncertainPartCount: uncertainParts.length }
  });
}

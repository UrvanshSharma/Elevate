function getApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return process.env.NODE_ENV !== 'test' && key && key !== 'YOUR_GEMINI_API_KEY' ? key : '';
}

async function getAccountApiKey(userId) {
  const serverKey = getApiKey();
  if (serverKey || !userId) return serverKey;
  const { isDbConnected } = require('./db');
  if (!isDbConnected()) return '';
  const { User } = require('./models');
  const account = await User.findById(userId).select('+geminiApiKey').lean();
  return account?.geminiApiKey?.trim() || '';
}

function extractJsonBlock(raw) {
  const trimmed = raw.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(unfenced); } catch {}
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    try { return JSON.parse(fencedMatch[1].trim()); } catch {}
  }
  const start = trimmed.search(/[\[{]/);
  if (start >= 0) {
    const open = trimmed[start];
    const close = open === '[' ? ']' : '}';
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (escaped) { escaped = false; continue; }
      if (ch === '\\' && inString) { escaped = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === open) depth++;
      else if (ch === close && --depth === 0) {
        return JSON.parse(trimmed.slice(start, i + 1));
      }
    }
  }
  return JSON.parse(unfenced);
}

async function generateJson(prompt, apiKey, { model = 'gemini-3.5-flash-lite', timeout = 30000 } = {}) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' } })
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error('Gemini returned HTTP ' + response.status);
    error.status = response.status;
    error.invalidKey = body?.error?.details?.some(detail => detail?.reason === 'API_KEY_INVALID');
    if (response.status === 429) {
      const details = Array.isArray(body?.error?.details) ? body.error.details : [];
      error.quotaMetric = details.flatMap(detail => detail.violations || [])
        .map(item => item.quotaMetric).find(value => typeof value === 'string' && /^[\w./-]{1,180}$/.test(value));
    }
    throw error;
  }
  const data = await response.json();
  const candidate = data.candidates?.[0];
  const raw = (candidate?.content?.parts || []).filter(part => !part.thought).map(part => part.text || '').join('').trim();
  return extractJsonBlock(raw);
}

module.exports = { getApiKey, getAccountApiKey, generateJson, extractJsonBlock };

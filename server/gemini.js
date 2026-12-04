const { User } = require('./models');
const { isDbConnected } = require('./db');

function configuredKey(value) {
  return typeof value === 'string' && !value.includes('YOUR_GEMINI_API_KEY') ? value.trim() : '';
}

async function getApiKey(req) {
  const header = req.get('x-gemini-key');
  if (header === 'none' || header === '') return '';
  const supplied = configuredKey(header) || configuredKey(req.body?.geminiApiKey);
  if (supplied) return supplied;
  if (req.user && isDbConnected()) {
    const account = await User.findById(req.user.id).select('geminiApiKey').lean();
    if (configuredKey(account?.geminiApiKey)) return account.geminiApiKey;
  }
  return process.env.NODE_ENV === 'test' ? '' : configuredKey(process.env.GEMINI_API_KEY);
}

async function generateJson(prompt, apiKey, { model = 'gemini-3.5-flash-lite', timeout = 30000 } = {}) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } })
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error('Gemini returned HTTP ' + response.status);
    error.status = response.status;
    error.invalidKey = body?.error?.details?.some(detail => detail?.reason === 'API_KEY_INVALID');
    throw error;
  }
  const data = await response.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, ''));
}

function geminiFailureMessage(error) {
  if (error.invalidKey || error.status === 401) return 'Gemini rejected the API key. Check the key in Gemini settings.';
  if (error.status === 403) return 'Gemini denied access. Check the API key permissions.';
  if (error.status === 429) return 'Gemini reached its quota or rate limit. Try again later.';
  if (error.status === 404) return 'The configured Gemini model is unavailable for this key.';
  return 'Gemini could not complete the request. Try again later.';
}

module.exports = { getApiKey, generateJson, configuredKey, geminiFailureMessage };

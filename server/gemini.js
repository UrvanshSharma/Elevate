function getApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return process.env.NODE_ENV !== 'test' && key && key !== 'YOUR_GEMINI_API_KEY' ? key : '';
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

module.exports = { getApiKey, generateJson };

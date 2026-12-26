'use strict';
// BYOK vision providers. Keys live only in local settings on the user's PC;
// nothing is sent anywhere except the provider the user picked.
// Gemini and Ollama have free routes; OpenAI is optional.
const { buildPrompt, parseStep } = require('./prompt');

const DEFAULTS = {
  gemini: { model: 'gemini-2.0-flash' },
  openai: { model: 'gpt-4o-mini' },
  ollama: { model: 'llama3.2-vision', baseUrl: 'http://localhost:11434' },
};

function geminiRequest({ apiKey, model, prompt, imageBase64 }) {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: {
      contents: [{ parts: [
        { text: prompt },
        { inline_data: { mime_type: 'image/png', data: imageBase64 } },
      ] }],
      generationConfig: { temperature: 0, maxOutputTokens: 300 },
    },
    pick: (j) => j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(''),
  };
}
function openaiRequest({ apiKey, model, prompt, imageBase64 }) {
  return {
    url: 'https://api.openai.com/v1/chat/completions',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: {
      model, temperature: 0, max_tokens: 300,
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}` } },
      ] }],
    },
    pick: (j) => j?.choices?.[0]?.message?.content,
  };
}
function ollamaRequest({ model, baseUrl, prompt, imageBase64 }) {
  return {
    url: `${String(baseUrl || DEFAULTS.ollama.baseUrl).replace(/\/$/, '')}/api/chat`,
    headers: { 'content-type': 'application/json' },
    body: {
      model, stream: false, options: { temperature: 0 },
      messages: [{ role: 'user', content: prompt, images: [imageBase64] }],
    },
    pick: (j) => j?.message?.content,
  };
}
const BUILDERS = { gemini: geminiRequest, openai: openaiRequest, ollama: ollamaRequest };

async function askVision({ provider = 'gemini', apiKey, model, baseUrl, instruction, history, imageBase64, fetchImpl = fetch }) {
  const build = BUILDERS[provider];
  if (!build) throw new Error(`Unknown provider: ${provider}`);
  if (provider !== 'ollama' && !apiKey) {
    throw new Error(`No ${provider} API key saved. Add your own key in Clickora settings (it stays on this PC), or switch to local Ollama.`);
  }
  const req = build({
    apiKey, baseUrl, imageBase64,
    model: model || DEFAULTS[provider].model,
    prompt: buildPrompt(instruction, history),
  });
  const res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) });
  if (!res.ok) throw new Error(`${provider} request failed (${res.status}). Check the key/model and try again.`);
  const json = await res.json();
  const step = parseStep(req.pick(json));
  if (!step) throw new Error('The model did not return a usable step. Try saying it another way.');
  return step;
}
module.exports = { askVision, DEFAULTS, BUILDERS };

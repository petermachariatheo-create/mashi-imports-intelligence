import OpenAI from 'openai';

export function createOpenAIClient(provider) {
  return new OpenAI({
    apiKey: provider.apiKey || 'not-needed',
    baseURL: provider.baseUrl || undefined,
    defaultHeaders: { 'User-Agent': 'mashi-imports-intelligence' },
  });
}

export async function chatCompletion({ provider, model, messages, temperature, maxOutputTokens, topP, timeoutMs, retryCount = 0 }) {
  const client = createOpenAIClient(provider);
  const attempt = (async () => {
    const res = await client.chat.completions.create({
      model,
      messages,
      temperature,
      max_tokens: maxOutputTokens,
      top_p: topP,
      timeout: timeoutMs,
    });
    const msg = res.choices[0]?.message;
    const text = msg?.content ?? msg?.reasoning ?? '';
    return {
      text,
      usage: res.usage ?? null,
      raw: res,
    };
  })();

  if (retryCount <= 0) return attempt;

  try {
    return await attempt;
  } catch (err) {
    if (retryCount <= 0) throw err;
    return chatCompletion({ provider, model, messages, temperature, maxOutputTokens, topP, timeoutMs, retryCount: retryCount - 1 });
  }
}

export async function listModels(provider) {
  const client = createOpenAIClient(provider);
  const res = await client.models.list();
  return res.data.map((m) => m.id);
}

export function estimateTokens(text) {
  if (!text) return 0;
  // Rough heuristic: ~4 characters per token for English, plus whitespace correction.
  const words = text.split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  return Math.max(1, Math.ceil(chars / 4 + words * 0.3));
}
const stages = {
  new: 'ask about requirements',
  contacted: 'check whether the customer has questions',
  qualified: 'offer a proposal discussion',
};

function provider(env) {
  try {
    const url = new URL(env.CRM_AI_ENDPOINT);
    if (url.username || url.password || url.search || url.hash || !env.CRM_AI_MODEL) return null;
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    return url;
  } catch { return null; }
}

async function generate(input, env = process.env, invoke = fetch) {
  const { stage, channel, language } = input || {};
  if (typeof stage !== 'string' || !Object.hasOwn(stages, stage) ||
      !['Email', 'WhatsApp'].includes(channel) || !['English', 'Hindi'].includes(language)) {
    throw Object.assign(new Error('Invalid draft options'), { statusCode: 400 });
  }
  const url = provider(env);
  if (!url) throw Object.assign(new Error('AI is not configured'), { statusCode: 503 });
  const response = await invoke(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: {
      'Content-Type': 'application/json',
      ...(env.CRM_AI_KEY ? { Authorization: 'Bearer ' + env.CRM_AI_KEY } : {}),
    },
    body: JSON.stringify({
      model: env.CRM_AI_MODEL,
      messages: [{ role: 'user', content:
        'Write only a concise professional ' + channel + ' follow-up in ' + language +
        ' to ' + stages[stage] + '. Use a neutral greeting and ask for a convenient time. ' +
        'No names, signatures, invented details, prices, links, promises or markdown. Maximum 70 words.' }],
      max_tokens: 300,
    }),
  });
  if (!response.ok) throw new Error('Draft unavailable');
  const result = await response.json();
  const text = result?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new Error('Invalid draft');
  return text.trim();
}

module.exports = { generate, provider };
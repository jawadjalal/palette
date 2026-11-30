// Records the model's answers to ten varied briefs, with the same system prompt and settings as
// api/palette.ts, so test/variety.test.ts can check that different briefs give different systems.
// Usage: node scripts/variety.mjs [out.json]   (reads the Morph key from MORPH_API_KEY or ~/.config/morph/api_key)
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

export const PROMPTS = [
  'a night ferry line across the Baltic',
  'the london underground at 6am',
  'a pachinko parlour in Tokyo',
  'a coral reef research station at noon',
  "a children's science museum in Mexico City",
  'a fintech for freelance illustrators',
  'a Scandinavian sauna brand',
  'a heavy metal festival in Finland',
  'an organic baby food startup',
  'a luxury watchmaker in Geneva',
];

const out = process.argv[2] ?? new URL('../test/fixtures/variety.json', import.meta.url).pathname;
const src = readFileSync(new URL('../src/model/protocol.ts', import.meta.url), 'utf8');
const SYSTEM_PROMPT = /SYSTEM_PROMPT = `([\s\S]*?)`;/.exec(src)[1];
const key = process.env.MORPH_API_KEY ?? readFileSync(`${homedir()}/.config/morph/api_key`, 'utf8').trim();

async function ask(q) {
  const r = await fetch('https://api.morphllm.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    // Keep in step with api/palette.ts.
    body: JSON.stringify({
      model: 'morph-dsv41flash-1017',
      max_tokens: 900,
      temperature: 0.9,
      reasoning: { enabled: false },
      chat_template_kwargs: { thinking: false, enable_thinking: false },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: q },
      ],
    }),
  });
  const j = await r.json();
  return j.choices?.[0]?.message?.content ?? '';
}

const answers = await Promise.all(PROMPTS.map(async (prompt) => ({ prompt, text: await ask(prompt) })));
writeFileSync(out, JSON.stringify({ recorded: new Date().toISOString(), answers }, null, 1) + '\n');
console.log(`wrote ${answers.length} answers to ${out}`);

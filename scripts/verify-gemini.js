import { createGeminiAgent } from '../src/agent.js';
if (!process.env.GEMINI_API_KEY) { console.error('Add GEMINI_API_KEY to .env first.'); process.exit(1); }
try {
  const agent = createGeminiAgent({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' });
  const response = await agent({ contents: [{ role: 'user', parts: [{ text: 'Call recall to check my saved memory. Do not call any other tool.' }] }], memory: [], now: Date.now() });
  const calls = response.parts.filter(p => p.functionCall);
  if (!calls.some(p => p.functionCall.name === 'recall')) throw new Error('Expected function call missing.');
  console.log('Gemini authenticated and returned a real recall tool call.');
} catch (error) { console.error('Live check failed. Check your key, model access and free-tier quota. Error category:', error.status ?? error.name); process.exitCode = 1; }

import { GoogleGenAI } from '@google/genai';
if (!process.env.GEMINI_API_KEY) { console.error('Add GEMINI_API_KEY to .env first.'); process.exit(1); }
try {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const models = await ai.models.list();
  for await (const model of models) {
    if (model.supportedActions?.includes('generateContent')) console.log(model.name.replace(/^models\//, ''));
  }
} catch (error) { console.error('Cannot list models. Check your key and network. Error category:', error.status ?? error.name); process.exitCode = 1; }

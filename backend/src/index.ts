import { getEnv } from './config.js';
import { GroqProvider } from './ai/groq.js';
import { createApp } from './app.js';

try {
  const env = getEnv();

  const provider = new GroqProvider({
    apiKey: env.GROQ_API_KEY,
    baseUrl: env.AI_BASE_URL,
    model: env.GROQ_MODEL,
    timeoutMs: env.REQUEST_TIMEOUT_MS,
  });

  const app = createApp(provider);

  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(` HabitLog AI backend running on http://0.0.0.0:${env.PORT}`);
    console.log(`   Model: ${env.GROQ_MODEL}`);
  });
} catch (err: any) {
  console.error('Fatal startup error:', err?.message || err);
  process.exit(1);
}


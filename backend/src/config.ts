import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3000').transform((val) => parseInt(val, 10)),
  GROQ_API_KEY: z.string().min(1, 'GROQ_API_KEY is required and cannot be empty'),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),
  AI_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
  REQUEST_TIMEOUT_MS: z.string().default('15000').transform((val) => parseInt(val, 10)),
});

export type EnvConfig = z.infer<typeof envSchema>;

let parsedEnv: EnvConfig | null = null;

export function getEnv(forceReload = false): EnvConfig {
  if (parsedEnv && !forceReload) return parsedEnv;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error(' Environment validation failed:');
    result.error.issues.forEach((err) => {
      console.error(`   ${err.path.join('.')}: ${err.message}`);
    });
    throw new Error('Missing or invalid environment configuration');
  }

  parsedEnv = result.data;
  return parsedEnv;
}


import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().optional(),
  API_URL: z.string().optional(),
  WEB_URL: z.string().optional(),
  API_PORT: z.coerce.number().int().optional(),
  CORS_ORIGIN: z.string().optional(),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_NAME: z.string().default('sp_access_token'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  AI_PROVIDER: z.enum(['gemini', 'openai', 'demo']).default('gemini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  PUBLISHING_PROVIDER: z.enum(['mock']).default('mock'),
  WORKER_WAKE_URL: z.string().optional(),
  WORKER_RETRY_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  WORKER_RETRY_DELAY_MS: z.coerce.number().int().min(100).default(1500),
});

const parsed = envSchema.parse(process.env);
const derivedApiPort =
  parsed.API_PORT ??
  (parsed.API_URL ? Number(new URL(parsed.API_URL).port || 4000) : 4000);

export const env = {
  ...parsed,
  API_PORT: derivedApiPort,
  CORS_ORIGIN: parsed.CORS_ORIGIN || parsed.WEB_URL || 'http://localhost:3000',
};

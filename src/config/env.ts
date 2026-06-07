// src/config/env.ts
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

interface Environment {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  CLIENT_URL: string;
  DATABASE_URL: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;

  //========= TOKEN ==================
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;

  //========== BREVO ================
  BREVO_API_KEY: string;
  SENDER_EMAIL: string;
  SENDER_NAME: string;
}

const getEnvVariable = (key: string, defaultValue?: string): string => {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`❌ Environment variable configuration error: Missing key [${key}]`);
  }
  return value;
};

export const env: Environment = {
  PORT: parseInt(getEnvVariable('PORT', '5000'), 10),
  NODE_ENV: getEnvVariable('NODE_ENV', 'development') as Environment['NODE_ENV'],
  CLIENT_URL: getEnvVariable('CLIENT_URL'),
  DATABASE_URL: getEnvVariable('DATABASE_URL'),
  CLOUDINARY_CLOUD_NAME: getEnvVariable('CLOUDINARY_CLOUD_NAME'),
  CLOUDINARY_API_KEY: getEnvVariable('CLOUDINARY_API_KEY'),
  CLOUDINARY_API_SECRET: getEnvVariable('CLOUDINARY_API_SECRET'),

  JWT_ACCESS_SECRET: getEnvVariable('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: getEnvVariable('JWT_REFRESH_SECRET'),
  JWT_ACCESS_EXPIRES_IN: getEnvVariable('JWT_ACCESS_EXPIRES_IN', '15m'),
  JWT_REFRESH_EXPIRES_IN: getEnvVariable('JWT_REFRESH_EXPIRES_IN', '7d'),

  BREVO_API_KEY: getEnvVariable('BREVO_API_KEY'),
  SENDER_EMAIL: getEnvVariable('SENDER_EMAIL', 'no-reply@yourdomain.com'),
  SENDER_NAME: getEnvVariable('SENDER_NAME', 'System Portal'),
};
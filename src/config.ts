import dotenv from 'dotenv';
import { Config } from './types/index.js';

dotenv.config();

function getEnvOrThrow(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvOrDefault(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue;
}

// Парсит прокси URL формата http://user:pass@host:port
function parseProxyUrl(url: string): { type: string; host: string; port: string; user: string; pass: string } | null {
  if (!url) return null;

  try {
    // Формат: protocol://user:pass@host:port
    const match = url.match(/^(https?|socks5?):\/\/(?:([^:]+):([^@]+)@)?([^:]+):(\d+)$/);
    if (match) {
      return {
        type: match[1] === 'socks5' ? 'socks5' : 'http',
        user: match[2] || '',
        pass: match[3] || '',
        host: match[4],
        port: match[5],
      };
    }
  } catch {}
  return null;
}

// Получаем прокси из PROXY_URL или отдельных переменных
const proxyUrl = getEnvOrDefault('PROXY_URL', '');
const parsedProxy = parseProxyUrl(proxyUrl);

export const config: Config = {
  // Google Sheets
  googleSheetId: getEnvOrThrow('GOOGLE_SHEET_ID'),
  googleCredentialsPath: getEnvOrDefault('GOOGLE_CREDENTIALS_PATH', ''),
  googleCredentialsJson: getEnvOrDefault('GOOGLE_CREDENTIALS_JSON', ''),

  // Proxy (из PROXY_URL или отдельных переменных)
  proxyType: parsedProxy?.type || getEnvOrDefault('PROXY_TYPE', 'http'),
  proxyHost: parsedProxy?.host || getEnvOrDefault('PROXY_HOST', ''),
  proxyPort: parsedProxy?.port || getEnvOrDefault('PROXY_PORT', ''),
  proxyUser: parsedProxy?.user || getEnvOrDefault('PROXY_USER', ''),
  proxyPass: parsedProxy?.pass || getEnvOrDefault('PROXY_PASS', ''),
  proxyChangeIpUrl: getEnvOrDefault('PROXY_CHANGE_IP_URL', ''),

  // Browser
  headless: getEnvOrDefault('HEADLESS', 'true') === 'true',

  // Limits
  accountsBeforeIpChange: parseInt(getEnvOrDefault('ACCOUNTS_BEFORE_IP_CHANGE', '10')),
  maxRetries: parseInt(getEnvOrDefault('MAX_RETRIES', '3')),
  requestDelayMin: parseInt(getEnvOrDefault('REQUEST_DELAY_MIN', '2000')),
  requestDelayMax: parseInt(getEnvOrDefault('REQUEST_DELAY_MAX', '5000')),
};

export function hasProxy(): boolean {
  return !!(config.proxyHost && config.proxyPort);
}

export function getProxyUrl(): string | null {
  if (!hasProxy()) return null;

  const protocol = config.proxyType === 'socks5' ? 'socks5' : 'http';
  if (config.proxyUser && config.proxyPass) {
    return `${protocol}://${config.proxyUser}:${config.proxyPass}@${config.proxyHost}:${config.proxyPort}`;
  }
  return `${protocol}://${config.proxyHost}:${config.proxyPort}`;
}

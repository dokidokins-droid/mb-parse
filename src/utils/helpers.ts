import { config } from '../config.js';

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomDelay(min?: number, max?: number): Promise<void> {
  const minMs = min ?? config.requestDelayMin;
  const maxMs = max ?? config.requestDelayMax;
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return delay(ms);
}

export function extractPassword(text: string): string | null {
  // Паттерны для поиска пароля в письме Mamba
  const patterns = [
    /[Пп]ароль[:\s]+([A-Za-z0-9!@#$%^&*()_+\-=\[\]{}|;:,.<>?]+)/i,
    /[Pp]assword[:\s]+([A-Za-z0-9!@#$%^&*()_+\-=\[\]{}|;:,.<>?]+)/i,
    /Ваш пароль[:\s]+([A-Za-z0-9!@#$%^&*()_+\-=\[\]{}|;:,.<>?]+)/i,
    /Your password[:\s]+([A-Za-z0-9!@#$%^&*()_+\-=\[\]{}|;:,.<>?]+)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return null;
}

export function extractConfirmLink(text: string, html: string): string | null {
  // Паттерны для поиска ссылки подтверждения
  const patterns = [
    /href=["']([^"']*(?:confirm|activate|verify|registration)[^"']*)["']/gi,
    /href=["']([^"']*mamba\.ru[^"']*(?:confirm|activate|verify)[^"']*)["']/gi,
    /(https?:\/\/[^\s<>"']*(?:confirm|activate|verify|registration)[^\s<>"']*)/gi,
    /(https?:\/\/[^\s<>"']*mamba\.ru[^\s<>"']*)/gi,
  ];

  // Сначала ищем в HTML
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && match[1]) {
      // Извлекаем URL из href
      const urlMatch = match[0].match(/href=["']([^"']+)["']/i);
      if (urlMatch) {
        return urlMatch[1];
      }
      return match[1];
    }
  }

  // Затем ищем в тексте
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

export function sanitizeForSheet(value: string | null): string {
  if (!value) return '';
  // Убираем символы которые могут сломать Google Sheets
  return value.replace(/[\r\n\t]/g, ' ').trim();
}

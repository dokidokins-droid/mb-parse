type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug';

const colors = {
  info: '\x1b[36m',    // Cyan
  warn: '\x1b[33m',    // Yellow
  error: '\x1b[31m',   // Red
  success: '\x1b[32m', // Green
  debug: '\x1b[90m',   // Gray
  reset: '\x1b[0m',
};

function getTimestamp(): string {
  return new Date().toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function log(level: LogLevel, message: string, data?: unknown): void {
  const timestamp = getTimestamp();
  const color = colors[level];
  const prefix = level.toUpperCase().padEnd(7);

  console.log(`${colors.debug}[${timestamp}]${colors.reset} ${color}${prefix}${colors.reset} ${message}`);

  if (data !== undefined) {
    console.log(`${colors.debug}         └─${colors.reset}`, data);
  }
}

export const logger = {
  info: (message: string, data?: unknown) => log('info', message, data),
  warn: (message: string, data?: unknown) => log('warn', message, data),
  error: (message: string, data?: unknown) => log('error', message, data),
  success: (message: string, data?: unknown) => log('success', message, data),
  debug: (message: string, data?: unknown) => log('debug', message, data),

  progress: (current: number, total: number, message: string) => {
    const percent = Math.round((current / total) * 100);
    const bar = '█'.repeat(Math.floor(percent / 5)) + '░'.repeat(20 - Math.floor(percent / 5));
    console.log(`${colors.info}[${bar}] ${percent}% (${current}/${total})${colors.reset} ${message}`);
  },

  separator: () => {
    console.log(`${colors.debug}${'─'.repeat(60)}${colors.reset}`);
  },
};

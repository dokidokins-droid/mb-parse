import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { config } from '../config.js';
import { ProxyService } from './proxy.js';
import { logger } from '../utils/logger.js';

export class BrowserService {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private proxyService: ProxyService;

  constructor(proxyService: ProxyService) {
    this.proxyService = proxyService;
  }

  async launch(): Promise<void> {
    logger.info('Запуск браузера...');

    const launchOptions: Parameters<typeof chromium.launch>[0] = {
      headless: config.headless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-software-rasterizer',
      ],
    };

    // Для Replit/Docker используем системный Chromium
    if (process.env.REPLIT || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium-browser';
    }

    this.browser = await chromium.launch(launchOptions);

    // Настройки контекста
    const contextOptions: Parameters<Browser['newContext']>[0] = {
      viewport: { width: 1366, height: 768 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
    };

    // Добавляем прокси если настроен
    const proxyConfig = this.proxyService.getProxyConfig();
    if (proxyConfig) {
      contextOptions.proxy = proxyConfig;
      logger.info(`Прокси: ${proxyConfig.server}`);
    }

    this.context = await this.browser.newContext(contextOptions);

    // Устанавливаем дополнительные заголовки
    await this.context.setExtraHTTPHeaders({
      'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
    });

    logger.success('Браузер запущен');
  }

  async newPage(): Promise<Page> {
    if (!this.context) {
      throw new Error('Browser context not initialized. Call launch() first.');
    }

    const page = await this.context.newPage();

    // Скрываем признаки автоматизации
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
    });

    return page;
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
    logger.info('Браузер закрыт');
  }

  async restart(): Promise<void> {
    logger.info('Перезапуск браузера...');
    await this.close();
    await this.launch();
  }

  isRunning(): boolean {
    return this.browser !== null && this.context !== null;
  }
}

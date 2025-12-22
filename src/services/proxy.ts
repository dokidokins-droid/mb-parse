import { config, hasProxy, getProxyUrl } from '../config.js';
import { logger } from '../utils/logger.js';
import { delay } from '../utils/helpers.js';

export class ProxyService {
  private lastChangeTime: number = 0;
  private minChangeInterval = 5000; // Минимум 5 секунд между сменами IP

  getProxyConfig(): { server: string; username?: string; password?: string } | undefined {
    if (!hasProxy()) {
      return undefined;
    }

    // Поддержка HTTP и SOCKS5 прокси
    const proxyType = config.proxyType || 'socks5';
    const proxyConfig: { server: string; username?: string; password?: string } = {
      server: `${proxyType}://${config.proxyHost}:${config.proxyPort}`,
    };

    if (config.proxyUser && config.proxyPass) {
      proxyConfig.username = config.proxyUser;
      proxyConfig.password = config.proxyPass;
    }

    return proxyConfig;
  }

  async changeIP(): Promise<boolean> {
    if (!config.proxyChangeIpUrl) {
      logger.warn('URL для смены IP не настроен');
      return false;
    }

    // Проверяем минимальный интервал между сменами
    const now = Date.now();
    const timeSinceLastChange = now - this.lastChangeTime;
    if (timeSinceLastChange < this.minChangeInterval) {
      const waitTime = this.minChangeInterval - timeSinceLastChange;
      logger.debug(`Ожидание ${waitTime}ms перед сменой IP...`);
      await delay(waitTime);
    }

    try {
      logger.info('Запрос на смену IP...');

      const response = await fetch(config.proxyChangeIpUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const text = await response.text();
      this.lastChangeTime = Date.now();

      // Пытаемся распарсить JSON ответ
      try {
        const data = JSON.parse(text);
        logger.success('IP успешно изменен', data);
      } catch {
        // Если не JSON, просто логируем текст
        logger.success(`IP изменен: ${text.slice(0, 100)}`);
      }

      // Даём время на применение нового IP
      await delay(3000);

      return true;
    } catch (error) {
      logger.error('Ошибка при смене IP', error);
      return false;
    }
  }

  getProxyUrl(): string | null {
    return getProxyUrl();
  }

  isEnabled(): boolean {
    return hasProxy();
  }
}

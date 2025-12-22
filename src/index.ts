import { config } from './config.js';
import { SheetsService } from './services/sheets.js';
import { ProxyService } from './services/proxy.js';
import { BrowserService } from './services/browser.js';
import { ParserService } from './services/parser.js';
import { logger } from './utils/logger.js';
import { randomDelay, delay } from './utils/helpers.js';
import { mkdirSync } from 'fs';

async function main() {
  logger.separator();
  logger.info('MambParser v1.0.0');
  logger.separator();

  // Создаём папку для скриншотов
  try {
    mkdirSync('screenshots', { recursive: true });
  } catch {}

  // Инициализация сервисов
  logger.info('Инициализация сервисов...');

  const sheetsService = new SheetsService();
  const proxyService = new ProxyService();
  const browserService = new BrowserService(proxyService);
  const parserService = new ParserService(browserService, proxyService);

  // Проверяем подключение к Google Sheets
  const sheetsConnected = await sheetsService.testConnection();
  if (!sheetsConnected) {
    logger.error('Не удалось подключиться к Google Sheets. Проверьте credentials.json и GOOGLE_SHEET_ID');
    process.exit(1);
  }

  // Загружаем аккаунты
  const accounts = await sheetsService.getAccounts();
  const unprocessedAccounts = accounts.filter((a) => !a.alreadyProcessed);

  if (unprocessedAccounts.length === 0) {
    logger.info('Нет аккаунтов для обработки');
    process.exit(0);
  }

  logger.info(`Будет обработано: ${unprocessedAccounts.length} аккаунтов`);
  logger.info(`Настройки: headless=${config.headless}, proxy=${proxyService.isEnabled() ? 'да' : 'нет'}`);
  logger.separator();

  // Запускаем браузер
  await browserService.launch();

  // Статистика
  let processed = 0;
  let successful = 0;
  let failed = 0;

  // Graceful shutdown
  let isShuttingDown = false;

  const shutdown = async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.separator();
    logger.warn('Получен сигнал остановки, завершение...');
    await browserService.close();

    logger.separator();
    logger.info('Статистика:');
    logger.info(`  Обработано: ${processed}/${unprocessedAccounts.length}`);
    logger.success(`  Успешно: ${successful}`);
    logger.error(`  Ошибки: ${failed}`);
    logger.separator();

    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Обработка аккаунтов
  for (let i = 0; i < unprocessedAccounts.length; i++) {
    if (isShuttingDown) break;

    const account = unprocessedAccounts[i];

    // Смена IP каждые N аккаунтов
    if (i > 0 && i % config.accountsBeforeIpChange === 0) {
      logger.info(`Смена IP (каждые ${config.accountsBeforeIpChange} аккаунтов)...`);
      await proxyService.changeIP();
      await delay(5000);
    }

    logger.separator();
    logger.progress(i + 1, unprocessedAccounts.length, account.login);

    try {
      // Обрабатываем аккаунт
      const result = await parserService.processAccount(account);

      // Записываем результат
      await sheetsService.writeResult(account.row, result);

      // Обновляем статистику
      processed++;
      if (result.status === 'success') {
        successful++;
      } else {
        failed++;
      }
    } catch (error: any) {
      logger.error(`Критическая ошибка при обработке ${account.login}`, error.message);
      failed++;
      processed++;

      // При критической ошибке перезапускаем браузер
      try {
        await browserService.restart();
      } catch (restartError) {
        logger.error('Не удалось перезапустить браузер', restartError);
        break;
      }
    }

    // Случайная задержка между аккаунтами
    if (i < unprocessedAccounts.length - 1 && !isShuttingDown) {
      await randomDelay();
    }
  }

  // Завершение
  await browserService.close();

  logger.separator();
  logger.success('Обработка завершена!');
  logger.info('Статистика:');
  logger.info(`  Обработано: ${processed}/${unprocessedAccounts.length}`);
  logger.success(`  Успешно: ${successful}`);
  logger.error(`  Ошибки: ${failed}`);
  logger.separator();
}

// Запуск
main().catch((error) => {
  logger.error('Фатальная ошибка', error);
  process.exit(1);
});

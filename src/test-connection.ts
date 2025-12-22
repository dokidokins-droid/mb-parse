import { config } from './config.js';
import { SheetsService } from './services/sheets.js';
import { logger } from './utils/logger.js';

async function testConnection() {
  logger.separator();
  logger.info('Тест подключения к Google Sheets');
  logger.separator();

  logger.info(`Sheet ID: ${config.googleSheetId}`);
  logger.info(`Credentials: ${config.googleCredentialsJson ? 'из переменной JSON' : 'из файла'}`);

  try {
    const sheets = new SheetsService();
    const connected = await sheets.testConnection();

    if (connected) {
      logger.separator();
      logger.info('Загрузка аккаунтов...');
      const accounts = await sheets.getAccounts();

      logger.separator();
      logger.info(`Первые 5 аккаунтов:`);
      accounts.slice(0, 5).forEach((acc, i) => {
        logger.info(`  ${i + 1}. ${acc.login} | обработан: ${acc.alreadyProcessed ? 'да' : 'нет'}`);
      });
    }

    logger.separator();
  } catch (error: any) {
    logger.error('Ошибка:', error.message);
    if (error.message.includes('not found')) {
      logger.warn('Возможно таблица не расшарена на Service Account email');
    }
  }
}

testConnection();

import { google, sheets_v4 } from 'googleapis';
import { config } from '../config.js';
import { Account, ParseResult } from '../types/index.js';
import { logger } from '../utils/logger.js';
import { sanitizeForSheet } from '../utils/helpers.js';
import { readFileSync, existsSync } from 'fs';

export class SheetsService {
  private sheets: sheets_v4.Sheets;
  private sheetName = 'МамбПарс';

  constructor() {
    let credentials: any;

    // Поддержка JSON напрямую из переменной или из файла
    if (config.googleCredentialsJson) {
      try {
        credentials = JSON.parse(config.googleCredentialsJson);
        // Исправляем экранирование \n в private_key (Replit иногда ломает)
        if (credentials.private_key) {
          credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
        }
        logger.debug('Используем credentials из GOOGLE_CREDENTIALS_JSON');
      } catch (parseError) {
        logger.error('Ошибка парсинга GOOGLE_CREDENTIALS_JSON:', parseError);
        throw new Error('Невалидный JSON в GOOGLE_CREDENTIALS_JSON');
      }
    } else if (config.googleCredentialsPath && existsSync(config.googleCredentialsPath)) {
      credentials = JSON.parse(readFileSync(config.googleCredentialsPath, 'utf-8'));
      logger.debug('Используем credentials из файла');
    } else {
      throw new Error('Не найдены Google credentials. Укажите GOOGLE_CREDENTIALS_JSON или GOOGLE_CREDENTIALS_PATH');
    }

    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    this.sheets = google.sheets({ version: 'v4', auth });
  }

  async getAccounts(): Promise<Account[]> {
    logger.info('Загрузка аккаунтов из Google Sheets...');

    try {
      // Читаем столбцы B и C (логин и пароль) начиная со 2 строки
      const loginPasswordResponse = await this.sheets.spreadsheets.values.get({
        spreadsheetId: config.googleSheetId,
        range: `${this.sheetName}!B2:C`,
      });

      // Читаем столбец G (результат) для проверки обработанных
      const resultResponse = await this.sheets.spreadsheets.values.get({
        spreadsheetId: config.googleSheetId,
        range: `${this.sheetName}!G2:G`,
      });

      const loginPasswordRows = loginPasswordResponse.data.values || [];
      const resultRows = resultResponse.data.values || [];

      const accounts: Account[] = [];

      for (let i = 0; i < loginPasswordRows.length; i++) {
        const row = loginPasswordRows[i];
        const login = row[0]?.trim();
        const password = row[1]?.trim();

        if (!login || !password) continue;

        // Проверяем, обработан ли уже этот аккаунт (есть ли данные в G)
        const resultValue = resultRows[i]?.[0]?.trim();
        const alreadyProcessed = !!resultValue;

        accounts.push({
          row: i + 2, // +2 потому что начинаем с строки 2 и индекс с 0
          login,
          password,
          alreadyProcessed,
        });
      }

      const unprocessed = accounts.filter((a) => !a.alreadyProcessed);
      logger.success(`Загружено ${accounts.length} аккаунтов, ${unprocessed.length} не обработано`);

      return accounts;
    } catch (error) {
      logger.error('Ошибка при загрузке аккаунтов из Google Sheets', error);
      throw error;
    }
  }

  async writeResult(row: number, result: ParseResult): Promise<void> {
    try {
      let values: string[];

      if (result.status === 'success') {
        values = [
          sanitizeForSheet(result.login),
          sanitizeForSheet(result.mambaPassword),
          sanitizeForSheet(result.emailPassword),
          sanitizeForSheet(result.confirmLink),
        ];
      } else {
        // При ошибке записываем статус вместо пароля мамбы
        const statusMessages: Record<string, string> = {
          no_email: 'нет письма',
          captcha: 'капча',
          login_failed: 'неверный пароль',
          blocked: 'заблокирован',
          timeout: 'ошибка загрузки',
          error: result.errorMessage || 'ошибка',
        };

        values = [
          sanitizeForSheet(result.login),
          statusMessages[result.status] || result.status,
          sanitizeForSheet(result.emailPassword),
          '',
        ];
      }

      await this.sheets.spreadsheets.values.update({
        spreadsheetId: config.googleSheetId,
        range: `${this.sheetName}!G${row}:J${row}`,
        valueInputOption: 'RAW',
        requestBody: {
          values: [values],
        },
      });

      if (result.status === 'success') {
        logger.success(`Строка ${row}: данные записаны`);
      } else {
        logger.warn(`Строка ${row}: записан статус "${values[1]}"`);
      }
    } catch (error) {
      logger.error(`Ошибка записи в строку ${row}`, error);
      throw error;
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await this.sheets.spreadsheets.get({
        spreadsheetId: config.googleSheetId,
      });
      logger.success(`Подключено к таблице: ${response.data.properties?.title}`);
      return true;
    } catch (error) {
      logger.error('Не удалось подключиться к Google Sheets', error);
      return false;
    }
  }
}

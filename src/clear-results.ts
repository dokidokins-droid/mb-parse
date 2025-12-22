import { google } from 'googleapis';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { readFileSync } from 'fs';

async function clearResults() {
  logger.info('Очистка результатов в таблице...');

  const credentials = JSON.parse(readFileSync(config.googleCredentialsPath, 'utf-8'));
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const sheets = google.sheets({ version: 'v4', auth });

  // Очищаем столбцы G-J начиная со строки 2
  await sheets.spreadsheets.values.clear({
    spreadsheetId: config.googleSheetId,
    range: 'МамбПарс!G2:J100',
  });

  logger.success('Столбцы G-J очищены!');
}

clearResults();

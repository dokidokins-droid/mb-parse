import { Page } from 'playwright';
import { RamblerPage, LoginResult } from '../pages/rambler.js';
import { Account, ParseResult } from '../types/index.js';
import { ProxyService } from './proxy.js';
import { BrowserService } from './browser.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { delay } from '../utils/helpers.js';

export class ParserService {
  private browserService: BrowserService;
  private proxyService: ProxyService;

  constructor(browserService: BrowserService, proxyService: ProxyService) {
    this.browserService = browserService;
    this.proxyService = proxyService;
  }

  async processAccount(account: Account): Promise<ParseResult> {
    const baseResult: Omit<ParseResult, 'status' | 'mambaPassword' | 'confirmLink'> = {
      login: account.login,
      emailPassword: account.password,
    };

    let page: Page | null = null;
    let retries = 0;

    while (retries < config.maxRetries) {
      try {
        page = await this.browserService.newPage();
        const ramblerPage = new RamblerPage(page);

        // Пытаемся войти
        const loginResult = await this.attemptLogin(ramblerPage, account, retries);

        if (!loginResult.success) {
          if (loginResult.reason === 'captcha') {
            // При капче меняем IP и пробуем снова
            logger.warn(`Капча обнаружена, меняем IP и пробуем снова (попытка ${retries + 1}/${config.maxRetries})`);
            await this.handleRetry(page);
            retries++;
            continue;
          } else if (loginResult.reason === 'timeout') {
            // При таймауте пробуем снова
            logger.warn(`Таймаут, попытка ${retries + 1}/${config.maxRetries}`);
            await this.handleRetry(page);
            retries++;
            continue;
          } else {
            // Другие ошибки - не повторяем
            await this.closePage(page);
            return {
              ...baseResult,
              mambaPassword: null,
              confirmLink: null,
              status: loginResult.reason,
              errorMessage: loginResult.message,
            };
          }
        }

        // Вход успешен - ищем письмо
        const searchResult = await ramblerPage.searchMambaEmail();

        if (!searchResult.found) {
          await this.closePage(page);
          return {
            ...baseResult,
            mambaPassword: null,
            confirmLink: null,
            status: 'no_email',
          };
        }

        // Парсим содержимое письма
        const emailData = await ramblerPage.parseEmailContent(searchResult.emailElement);

        if (!emailData) {
          await this.closePage(page);
          return {
            ...baseResult,
            mambaPassword: null,
            confirmLink: null,
            status: 'no_email',
            errorMessage: 'Не удалось извлечь данные из письма',
          };
        }

        // Успех!
        await ramblerPage.logout();
        await this.closePage(page);

        return {
          ...baseResult,
          mambaPassword: emailData.mambaPassword,
          confirmLink: emailData.confirmLink,
          status: 'success',
        };
      } catch (error: any) {
        logger.error(`Ошибка обработки аккаунта ${account.login}`, error.message);

        if (page) {
          try {
            // Сохраняем скриншот для отладки
            const ramblerPage = new RamblerPage(page);
            await ramblerPage.takeScreenshot(`error_${account.login}`);
          } catch {}
          await this.closePage(page);
        }

        // Проверяем, стоит ли повторять
        if (error.name === 'TimeoutError' || error.message?.includes('net::')) {
          await this.handleRetry(null);
          retries++;
          continue;
        }

        return {
          ...baseResult,
          mambaPassword: null,
          confirmLink: null,
          status: 'error',
          errorMessage: error.message,
        };
      }
    }

    // Исчерпали все попытки
    return {
      ...baseResult,
      mambaPassword: null,
      confirmLink: null,
      status: 'error',
      errorMessage: `Не удалось после ${config.maxRetries} попыток`,
    };
  }

  private async attemptLogin(
    ramblerPage: RamblerPage,
    account: Account,
    attemptNumber: number
  ): Promise<LoginResult> {
    logger.debug(`Попытка входа ${attemptNumber + 1} для ${account.login}`);
    return ramblerPage.login(account.login, account.password);
  }

  private async handleRetry(page: Page | null): Promise<void> {
    // Закрываем текущую страницу
    if (page) {
      await this.closePage(page);
    }

    // Меняем IP
    const ipChanged = await this.proxyService.changeIP();
    if (!ipChanged) {
      logger.warn('Не удалось сменить IP, продолжаем с текущим');
    }

    // Даём время на стабилизацию
    await delay(5000);
  }

  private async closePage(page: Page): Promise<void> {
    try {
      await page.close();
    } catch {
      // Игнорируем ошибки закрытия
    }
  }
}

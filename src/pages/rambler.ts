import { Page } from 'playwright';
import { logger } from '../utils/logger.js';
import { delay } from '../utils/helpers.js';
import { EmailData } from '../types/index.js';

export type LoginResult =
  | { success: true }
  | { success: false; reason: 'captcha' | 'invalid_credentials' | 'blocked' | 'timeout' | 'error'; message?: string };

export type SearchResult =
  | { found: true; emailElement: any }
  | { found: false };

export class RamblerPage {
  private page: Page;
  private loginUrl = 'https://id.rambler.ru/login-20/login?back=https%3A%2F%2Fmail.rambler.ru%2F&rname=mail&theme=mail&session=false';

  // Селекторы (могут потребовать корректировки после тестирования)
  private selectors = {
    // Форма входа
    loginInput: 'input[name="login"], input[placeholder*="Почта"], input[type="email"]',
    passwordInput: 'input[name="password"], input[type="password"]',
    submitButton: 'button[data-cerber-id="login_form::main::login_button"], button[type="submit"]',

    // Капча
    captcha: 'iframe[src*="captcha"], .captcha, [class*="captcha"], [id*="captcha"]',

    // Ошибки входа
    loginError: '.error-message, [class*="error"], [data-test="login-error"]',

    // Почтовый интерфейс (индикаторы успешного входа)
    inbox: '.mail-list, [class*="inbox"], [data-test="mail-list"], .folder-list',
    mailList: '.mail-item, .letter-list-item, [class*="letter"], [data-test="mail-item"]',

    // Папки
    folderInbox: '[data-folder-id="0"], [title*="Входящие"], a[href*="folder/inbox"]',
    folderSocial: '[title*="Социальные"], [title*="соцсет"], a[href*="social"]',
    folderSpam: '[title*="Спам"], [data-folder-id="5"], a[href*="spam"]',

    // Письмо
    emailSubject: '.letter-subject, .mail-subject, [class*="subject"]',
    emailContent: '.letter-body, .mail-body, [class*="body"], article',
    emailFrom: '.letter-from, [class*="from"], [class*="sender"]',
  };

  constructor(page: Page) {
    this.page = page;
  }

  // Умное ожидание элемента: проверяем каждые 2 сек, максимум maxAttempts раз
  private async waitForElement(selector: string, maxAttempts: number = 15): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const element = await this.page.$(selector);
        if (element) {
          return true;
        }
      } catch {
        // Страница ещё грузится, ждём
      }
      await delay(2000);
    }
    return false;
  }

  // Умное ожидание элемента по locator
  private async waitForLocator(locatorStr: string, maxAttempts: number = 15): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const locator = this.page.locator(locatorStr);
        if (await locator.count() > 0) {
          return true;
        }
      } catch {
        // Страница ещё грузится, ждём
      }
      await delay(2000);
    }
    return false;
  }

  async navigateToLogin(): Promise<void> {
    logger.debug('Переход на страницу входа Rambler...');
    await this.page.goto(this.loginUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(1000);
  }

  async detectCaptcha(): Promise<boolean> {
    try {
      // Ищем iframe капчи
      const captchaIframe = await this.page.$('iframe[src*="captcha"], iframe[src*="hcaptcha"], iframe[src*="recaptcha"]');
      if (captchaIframe) {
        const frame = await captchaIframe.contentFrame();
        if (frame) {
          // Проверяем чекбокс внутри iframe
          const uncheckedBox = await frame.$('#checkbox[aria-checked="false"]');
          if (uncheckedBox) {
            logger.warn('Обнаружена капча (чекбокс не отмечен)');
            return true;
          }
          // Если чекбокс отмечен - капча пройдена
          const checkedBox = await frame.$('#checkbox[aria-checked="true"]');
          if (checkedBox) {
            return false; // капча уже пройдена
          }
        }
        // Есть iframe но не можем проверить состояние
        logger.warn('Обнаружена капча (iframe)');
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  async login(email: string, password: string): Promise<LoginResult> {
    logger.info(`Вход в аккаунт: ${email}`);

    try {
      await this.navigateToLogin();

      // Проверяем капчу до входа
      if (await this.detectCaptcha()) {
        return { success: false, reason: 'captcha' };
      }

      // Ждём появления формы входа
      await this.page.waitForSelector(this.selectors.loginInput, { timeout: 10000 });

      // Вводим логин
      const loginInput = await this.page.$(this.selectors.loginInput);
      if (!loginInput) {
        return { success: false, reason: 'error', message: 'Не найдено поле логина' };
      }
      await loginInput.click();
      await this.page.keyboard.type(email, { delay: 50 });

      // Вводим пароль
      const passwordInput = await this.page.$(this.selectors.passwordInput);
      if (!passwordInput) {
        return { success: false, reason: 'error', message: 'Не найдено поле пароля' };
      }
      await passwordInput.click();
      await this.page.keyboard.type(password, { delay: 50 });

      // Нажимаем кнопку входа
      const submitButton = await this.page.$(this.selectors.submitButton);
      if (submitButton) {
        await submitButton.click();
      } else {
        await this.page.keyboard.press('Enter');
      }

      // Ждём результата
      await delay(3000);

      // Проверяем капчу после попытки входа
      if (await this.detectCaptcha()) {
        return { success: false, reason: 'captcha' };
      }

      // Проверяем ошибку входа
      const errorElement = await this.page.$(this.selectors.loginError);
      if (errorElement) {
        const errorText = await errorElement.textContent();
        if (errorText?.toLowerCase().includes('пароль') ||
            errorText?.toLowerCase().includes('неверн') ||
            errorText?.toLowerCase().includes('invalid')) {
          return { success: false, reason: 'invalid_credentials', message: errorText };
        }
        if (errorText?.toLowerCase().includes('заблокир') ||
            errorText?.toLowerCase().includes('blocked')) {
          return { success: false, reason: 'blocked', message: errorText };
        }
      }

      // Проверяем успешный вход (появление почтового интерфейса)
      try {
        await this.page.waitForSelector(this.selectors.inbox, { timeout: 15000 });
        logger.success('Успешный вход');
        return { success: true };
      } catch {
        // Проверяем URL - если мы в почте, то вход успешен
        const currentUrl = this.page.url();
        if (currentUrl.includes('/inbox') || currentUrl.includes('/folder') || currentUrl.includes('/mail')) {
          logger.success('Успешный вход (по URL)');
          return { success: true };
        }

        return { success: false, reason: 'error', message: 'Не удалось подтвердить успешный вход' };
      }
    } catch (error: any) {
      if (error.name === 'TimeoutError') {
        return { success: false, reason: 'timeout' };
      }
      return { success: false, reason: 'error', message: error.message };
    }
  }

  async searchMambaEmail(): Promise<SearchResult> {
    logger.info('Поиск письма от Mamba...');

    // Даём странице время на завершение редиректов
    logger.debug('Ожидание завершения редиректов...');
    await delay(3000);

    // Ждём появления кнопки "Подтвердить позже" (проверяем каждые 2 сек, макс 5 раз)
    logger.debug('Проверка запроса подтверждения телефона...');
    const hasConfirmBtn = await this.waitForElement('button.styles_confirmLater___bpNl', 5);
    if (hasConfirmBtn) {
      const confirmLaterBtn = await this.page.$('button.styles_confirmLater___bpNl');
      if (confirmLaterBtn) {
        logger.debug('Нажимаем "Подтвердить позже"...');
        await confirmLaterBtn.click();
        await delay(2000);
      }
    }

    // Ждём загрузки списка писем (проверяем наличие элементов списка)
    logger.debug('Ожидание загрузки списка писем...');
    await this.waitForElement('a[class*="ListItem-root"]', 10);

    // Обновляем страницу для стабильности
    logger.debug('Обновление страницы...');
    await this.page.reload({ waitUntil: 'domcontentloaded' });

    // Снова ждём загрузки списка после обновления
    await this.waitForElement('a[class*="ListItem-root"]', 10);

    // Ищем письмо с текстом "Ты в Мамбе"
    logger.debug('Поиск письма с текстом "Ты в Мамбе"...');
    const mambaSelector = 'a[class*="ListItem-root"]:has-text("Ты в Мамбе")';
    const hasMambaEmail = await this.waitForLocator(mambaSelector, 5);

    if (hasMambaEmail) {
      const mambaEmail = this.page.locator(mambaSelector).first();
      logger.success('Найдено письмо с текстом "Ты в Мамбе"');
      await mambaEmail.click();
      await delay(2000);
      return { found: true, emailElement: mambaEmail };
    }

    logger.warn('Письмо от Mamba не найдено');
    return { found: false };
  }

  async parseEmailContent(emailElement: any): Promise<EmailData | null> {
    logger.info('Парсинг содержимого письма...');

    try {
      // Ждём загрузки содержимого письма (проверяем каждые 2 сек, макс 10 раз)
      logger.debug('Ожидание загрузки контента письма...');
      const hasContent = await this.waitForElement('#part1', 10);
      if (!hasContent) {
        logger.warn('Контент письма не загрузился');
        return null;
      }

      let mambaPassword: string | null = null;
      let confirmLink: string | null = null;

      // Получаем весь HTML контент письма
      const part1 = await this.page.$('#part1');
      if (!part1) {
        logger.warn('Не найден контейнер письма #part1');
        return null;
      }

      const html = await part1.innerHTML();
      const text = await part1.textContent() || '';

      // Ищем пароль - обычно это строка из 6-12 символов после слова "Пароль"
      const passwordPatterns = [
        /[Пп]ароль[:\s]*([A-Za-z0-9]{6,12})/i,
        /[Пп]ароль[^<]*<[^>]*>([A-Za-z0-9]{6,12})</i,
        />([A-Za-z0-9]{6,12})<\/div>\s*<\/div>/i,
      ];

      for (const pattern of passwordPatterns) {
        const match = text.match(pattern) || html.match(pattern);
        if (match && match[1]) {
          mambaPassword = match[1].trim();
          logger.debug(`Найден пароль: ${mambaPassword}`);
          break;
        }
      }

      // Ищем ссылку подтверждения - кнопка с href на mamba.ru
      const confirmButton = await this.page.$('#part1 a.primary-button[href*="mamba.ru"]');
      if (confirmButton) {
        confirmLink = await confirmButton.getAttribute('href');
      }

      // Альтернативный поиск ссылки
      if (!confirmLink) {
        const allLinks = await this.page.$$('#part1 a[href*="mamba.ru"]');
        for (const link of allLinks) {
          const href = await link.getAttribute('href');
          if (href && (href.includes('confirm') || href.includes('redirect'))) {
            confirmLink = href;
            break;
          }
        }
      }

      // Декодируем &amp; в &
      if (confirmLink) {
        confirmLink = confirmLink.replace(/&amp;/g, '&');
      }

      if (mambaPassword || confirmLink) {
        logger.success(`Данные извлечены: пароль=${mambaPassword || 'нет'}, ссылка=${confirmLink ? 'да' : 'нет'}`);
        return {
          mambaPassword: mambaPassword || '',
          confirmLink: confirmLink || '',
        };
      }

      logger.warn('Не удалось извлечь данные из письма');
      return null;
    } catch (error) {
      logger.error('Ошибка парсинга письма', error);
      return null;
    }
  }

  async logout(): Promise<void> {
    try {
      // Пытаемся найти кнопку выхода
      const logoutButton = await this.page.$('[title*="Выход"], [title*="выйти"], a[href*="logout"]');
      if (logoutButton) {
        await logoutButton.click();
        await delay(1000);
      }
    } catch {
      // Игнорируем ошибки выхода
    }
  }

  async takeScreenshot(name: string): Promise<void> {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      await this.page.screenshot({
        path: `screenshots/${name}_${timestamp}.png`,
        fullPage: true
      });
      logger.debug(`Скриншот сохранён: ${name}_${timestamp}.png`);
    } catch {
      // Игнорируем ошибки скриншотов
    }
  }
}

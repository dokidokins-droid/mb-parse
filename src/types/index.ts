export interface Account {
  row: number;
  login: string;
  password: string;
  alreadyProcessed: boolean;
}

export type ParseStatus =
  | 'success'
  | 'no_email'
  | 'captcha'
  | 'login_failed'
  | 'invalid_credentials'
  | 'blocked'
  | 'timeout'
  | 'error';

export interface ParseResult {
  login: string;
  mambaPassword: string | null;
  emailPassword: string;
  confirmLink: string | null;
  status: ParseStatus;
  errorMessage?: string;
}

export interface ProxyConfig {
  server: string;
  username?: string;
  password?: string;
}

export interface Config {
  // Google Sheets
  googleSheetId: string;
  googleCredentialsPath: string;
  googleCredentialsJson: string;

  // Proxy
  proxyType: string;
  proxyHost: string;
  proxyPort: string;
  proxyUser: string;
  proxyPass: string;
  proxyChangeIpUrl: string;

  // Browser
  headless: boolean;

  // Limits
  accountsBeforeIpChange: number;
  maxRetries: number;
  requestDelayMin: number;
  requestDelayMax: number;
}

export interface EmailData {
  mambaPassword: string;
  confirmLink: string;
}

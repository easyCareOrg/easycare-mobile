import type { AppResourceMap } from './resources';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: AppResourceMap;
    returnNull: false;
  }
}

export {};

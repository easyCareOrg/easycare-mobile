# i18n (easycare-mobile)

Offline-first internationalization with `i18next` + `react-i18next` + `expo-localization`.

Supported languages: `es` (default/fallback), `ca` (Valencià), `en` (English, European date format `en-GB`).

## Conventions for migration PRs

- **Keys:** nested `camelCase` by screen/action, e.g. `medication.dose.taken`.
- **React UI:** `const { t } = useTranslation('namespace');` then `t('key', { name })`.
- **Outside React** (`src/domain/`, repositories, services): `import { t } from '@/i18n/core'` and always prefix the namespace, e.g. `t('errors:sync.cancelled')`. `core.ts` has no React Native/SecureStore imports, so it also loads under the Node unit tests (where it resolves to `es`). Don't import `@/i18n` or `@/i18n/instance` from these modules. Prefer passing copy from the UI layer when practical.
- **Module-level constants** are evaluated once: keep translation keys there and call `t` at use time so copy follows language changes.
- **Plurals:** i18next plural keys (`key_one` / `key_other`) or `{{count}}` with plural forms.
- **Interpolation:** `{{var}}`. HTML escaping is off (`escapeValue: false`) — safe for RN text.
- **Dates:** migrate hardcoded `'es-ES'` to `getDateBcp47Tag()` / `getDateFnsLocale()` from this module.
- **Parity:** every key added under `locales/es/` must exist in `ca` and `en`. `tests/i18n.test.cjs` fails CI on missing keys.
- **Namespaces:** keep domain-aligned JSON files listed in `config.ts` (`common`, `auth`, `profile`, …).

## Runtime notes

- Language preference is stored in SecureStore key `easycare.appLanguage` and is **not** cleared by `clearSession()` or Watermelon `resetDatabase()`.
- Axios sends `Accept-Language` (`es-ES` | `ca-ES` | `en-GB`) on every request, including auth.

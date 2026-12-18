# easyCare Mobile

Aplicación móvil multiplataforma de **easyCare**, diseñada para coordinar el cuidado diario de personas mayores conectando a coordinadores familiares, cuidadores y adultos mayores en un entorno compartido y preparado para funcionar sin conexión.

- **Backend asociado:** [easyCareOrg/easycare-backend](https://github.com/easyCareOrg/easycare-backend)

---

## Funcionalidades principales

- **Círculo de cuidado y roles adaptativos:** soporte para perfiles de **Coordinador familiar**, **Cuidador/a** (incluyendo rol combinado) y una experiencia simplificada dedicada al **Adulto mayor**.
- **Medicación (eMAR) y escáner de recetas:** gestión de pautas, registro inmutable de tomas, detección de conflictos y digitalización asistida de recetas.
- **Rutinas y tareas diarias:** planificación recurrente (`DAILY`, `WEEKLY`, `MONTHLY`, `CUSTOM`), tareas puntuales y seguimiento de progreso diario.
- **Bitácora clínica y constantes vitales:** registro de incidencias, constantes estándar y personalizadas, adjuntos fotográficos y traspasos de turno asistidos por voz.
- **Turnos, fichaje y visitas médicas:** control de horarios y horas de cuidado, calendario de visitas con detección de solapes e informes semanales exportables a PDF.
- **Chat familiar, notificaciones push y tarjeta de emergencia:** comunicación del círculo, alertas vía Firebase Cloud Messaging (FCM) y acceso rápido a información crítica.
- **Internacionalización:** interfaz completa en español (`es`), valenciano/catalán (`ca`) e inglés (`en`).

---

## Arquitectura offline-first

La aplicación utiliza **Expo + React Native** junto con **WatermelonDB** sobre SQLite como fuente de verdad local:

- Las pantallas leen de forma reactiva desde la base de datos local y permiten registrar tomas, tareas, constantes o visitas sin conexión a Internet.
- Un coordinador global (`SyncProvider` / `SyncManager`) gestiona la sincronización incremental (`POST /api/sync/pull` y `POST /api/sync/push`), el reintento con *backoff* exponencial, la resolución de conflictos (`409`) y el aislamiento de datos locales entre cuentas.
- Las credenciales de sesión se almacenan de forma cifrada mediante `expo-secure-store`.

Más detalles técnicos en [docs/offline-sync-architecture.md](docs/offline-sync-architecture.md) y [src/i18n/README.md](src/i18n/README.md).

---

## Stack tecnológico

- **Framework:** React Native `0.86` + Expo SDK `57` + Expo Router
- **Lenguaje y estilos:** TypeScript, NativeWind v4 (Tailwind CSS)
- **Persistencia offline:** WatermelonDB (`@nozbe/watermelondb`) sobre SQLite
- **Autenticación y seguridad:** JWT + Refresh Token (`expo-secure-store`), Google Sign-In
- **Notificaciones y multimedia:** `expo-notifications` (FCM), `expo-audio`, `expo-camera`, `expo-print`, `pdf-lib`
- **Internacionalización:** `i18next`, `react-i18next`, `expo-localization`
- **Calidad y pruebas:** Node test runner (`node --test`), ESLint, Prettier, TypeScript (`tsc --noEmit`)

---

## Requisitos previos

Dado que **WatermelonDB** y los módulos de notificaciones/autenticación requieren código nativo, **Expo Go no es compatible**: la app debe ejecutarse mediante un *Development Build* nativo.

- **Node.js 20+ (LTS)** y `npm`
- **Git**
- **Android Studio** (Android SDK, Platform Tools y un emulador AVD o dispositivo físico con depuración USB) para Android
- **Xcode** y **CocoaPods** (en macOS) para iOS
- **Backend en ejecución:** instancia local o remota de [easycare-backend](https://github.com/easyCareOrg/easycare-backend)

> **Nota para Windows:** activa las rutas largas del sistema (`LongPathsEnabled`) y en Git (`git config --global core.longpaths true`) para evitar errores al compilar dependencias nativas de Android.

---

## Instalación y configuración

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/easyCareOrg/easycare-mobile.git
cd easycare-mobile
npm ci --legacy-peer-deps
```

### 2. Configurar variables de entorno (`.env`)

Crea un archivo `.env` en la raíz a partir de la plantilla `.env.example`:

```bash
cp .env.example .env
```

| Variable | Obligatoria | Descripción |
| :--- | :---: | :--- |
| `EXPO_PUBLIC_API_URL` | Sí (producción / dispositivo físico sin Metro) | URL base del backend (sin barra final), p. ej. `https://api.example.com`. En emulador local se resuelve automáticamente a `http://10.0.2.2:8090` (Android) o `http://localhost:8090` (iOS). |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Opcional (para Google Sign-In) | OAuth 2.0 Web Client ID de Google Cloud Console (necesario para obtener `idToken` en Android). |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Opcional (iOS) | OAuth 2.0 iOS Client ID para compilaciones nativas de iOS. |
| `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | Opcional (iOS) | Esquema URL invertido de Google OAuth para el plugin nativo de iOS. |

### 3. Configurar Firebase (`google-services.json`)

El archivo `google-services.json` real está excluido del repositorio por seguridad. Para compilar Android con notificaciones push (FCM):

1. Descarga `google-services.json` desde tu proyecto en Firebase Console para el paquete Android configurado en `app.json` (puedes consultar la estructura esperada en [`google-services.example.json`](google-services.example.json)).
2. Colócalo en la raíz del proyecto como `google-services.json` para desarrollo local.
3. En **EAS Build**, define la variable de entorno de archivo `GOOGLE_SERVICES_JSON`: `app.config.js` resuelve automáticamente `process.env.GOOGLE_SERVICES_JSON || './google-services.json'`.

> **Seguridad de red:** `usesCleartextTraffic` está desactivado por defecto en `app.json` y se desactiva siempre en builds de producción (`EAS_BUILD_PROFILE=production` o `NODE_ENV=production`), permitiéndose únicamente en compilaciones de desarrollo local.

---

## Ejecución y scripts disponibles

```bash
# Compilar y ejecutar en emulador o dispositivo nativo
npm run android
npm run ios

# Iniciar el servidor de desarrollo Metro
npm start
npm run start:clear

# Verificación de calidad y pruebas
npm run lint
npm run typecheck
npm test
npm run format
```

---

## Licencia

Este proyecto se distribuye bajo la licencia **MIT**. Consulta el archivo [LICENSE](LICENSE) para más información.

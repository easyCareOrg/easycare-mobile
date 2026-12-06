import type { AppLanguage, AppNamespace } from './config';

import esActivities from './locales/es/activities.json';
import esAuth from './locales/es/auth.json';
import esCareCircle from './locales/es/careCircle.json';
import esCommon from './locales/es/common.json';
import esElderly from './locales/es/elderly.json';
import esEmergencyCard from './locales/es/emergencyCard.json';
import esErrors from './locales/es/errors.json';
import esFamilyChat from './locales/es/familyChat.json';
import esHome from './locales/es/home.json';
import esLogbook from './locales/es/logbook.json';
import esMedication from './locales/es/medication.json';
import esNotifications from './locales/es/notifications.json';
import esPantry from './locales/es/pantry.json';
import esOnboarding from './locales/es/onboarding.json';
import esProfile from './locales/es/profile.json';
import esShifts from './locales/es/shifts.json';
import esTimeEntries from './locales/es/timeEntries.json';
import esWeeklyReport from './locales/es/weeklyReport.json';

import caActivities from './locales/ca/activities.json';
import caAuth from './locales/ca/auth.json';
import caCareCircle from './locales/ca/careCircle.json';
import caCommon from './locales/ca/common.json';
import caElderly from './locales/ca/elderly.json';
import caEmergencyCard from './locales/ca/emergencyCard.json';
import caErrors from './locales/ca/errors.json';
import caFamilyChat from './locales/ca/familyChat.json';
import caHome from './locales/ca/home.json';
import caLogbook from './locales/ca/logbook.json';
import caMedication from './locales/ca/medication.json';
import caNotifications from './locales/ca/notifications.json';
import caPantry from './locales/ca/pantry.json';
import caOnboarding from './locales/ca/onboarding.json';
import caProfile from './locales/ca/profile.json';
import caShifts from './locales/ca/shifts.json';
import caTimeEntries from './locales/ca/timeEntries.json';
import caWeeklyReport from './locales/ca/weeklyReport.json';

import enActivities from './locales/en/activities.json';
import enAuth from './locales/en/auth.json';
import enCareCircle from './locales/en/careCircle.json';
import enCommon from './locales/en/common.json';
import enElderly from './locales/en/elderly.json';
import enEmergencyCard from './locales/en/emergencyCard.json';
import enErrors from './locales/en/errors.json';
import enFamilyChat from './locales/en/familyChat.json';
import enHome from './locales/en/home.json';
import enLogbook from './locales/en/logbook.json';
import enMedication from './locales/en/medication.json';
import enNotifications from './locales/en/notifications.json';
import enPantry from './locales/en/pantry.json';
import enOnboarding from './locales/en/onboarding.json';
import enProfile from './locales/en/profile.json';
import enShifts from './locales/en/shifts.json';
import enTimeEntries from './locales/en/timeEntries.json';
import enWeeklyReport from './locales/en/weeklyReport.json';

type NamespaceResources = Record<AppNamespace, Record<string, unknown>>;

export const resources = {
  es: {
    common: esCommon,
    auth: esAuth,
    onboarding: esOnboarding,
    home: esHome,
    medication: esMedication,
    activities: esActivities,
    logbook: esLogbook,
    shifts: esShifts,
    timeEntries: esTimeEntries,
    careCircle: esCareCircle,
    familyChat: esFamilyChat,
    emergencyCard: esEmergencyCard,
    weeklyReport: esWeeklyReport,
    notifications: esNotifications,
    pantry: esPantry,
    profile: esProfile,
    elderly: esElderly,
    errors: esErrors,
  },
  ca: {
    common: caCommon,
    auth: caAuth,
    onboarding: caOnboarding,
    home: caHome,
    medication: caMedication,
    activities: caActivities,
    logbook: caLogbook,
    shifts: caShifts,
    timeEntries: caTimeEntries,
    careCircle: caCareCircle,
    familyChat: caFamilyChat,
    emergencyCard: caEmergencyCard,
    weeklyReport: caWeeklyReport,
    notifications: caNotifications,
    pantry: caPantry,
    profile: caProfile,
    elderly: caElderly,
    errors: caErrors,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    onboarding: enOnboarding,
    home: enHome,
    medication: enMedication,
    activities: enActivities,
    logbook: enLogbook,
    shifts: enShifts,
    timeEntries: enTimeEntries,
    careCircle: enCareCircle,
    familyChat: enFamilyChat,
    emergencyCard: enEmergencyCard,
    weeklyReport: enWeeklyReport,
    notifications: enNotifications,
    pantry: enPantry,
    profile: enProfile,
    elderly: enElderly,
    errors: enErrors,
  },
} as const satisfies Record<AppLanguage, NamespaceResources>;

export type AppResourceMap = (typeof resources)['es'];

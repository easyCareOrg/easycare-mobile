/** Shared visual language for NativeWind screens and native navigation. */
export const colors = {
  primary: '#0f766e',
  primaryDark: '#115e59',
  background: '#f8fafc',
  surface: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  muted: '#64748b',
} as const;

/** Equivalent native styles for the bitácora sheets that use StyleSheet. */
export const nativeUi = {
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  sheetHandle: {
    width: 40,
    height: 6,
    backgroundColor: colors.border,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 16,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
  },
  submitButton: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
} as const;

export const ui = {
  screen: 'flex-1 bg-slate-50',
  content: 'w-full max-w-3xl self-center gap-4 px-5 py-6',
  title: 'text-2xl font-bold text-slate-900',
  subtitle: 'mt-1 text-base leading-6 text-slate-500',
  sectionTitle: 'text-xl font-bold text-slate-900',
  card: 'rounded-2xl border border-slate-200 bg-white p-4',
  primaryButton:
    'min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 active:bg-teal-800 disabled:opacity-50',
  secondaryButton:
    'min-h-12 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 active:bg-slate-100 disabled:opacity-50',
  dangerButton:
    'min-h-12 flex-row items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 active:bg-red-100 disabled:opacity-50',
  buttonText: 'text-base font-semibold text-white',
  input: 'min-h-12 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900',
} as const;

/**
 * Design System tokens extracted from Figma (`🧩 Design System`, node 664:53).
 * Pure TypeScript module (no React Native runtime imports) so it can be shared
 * by runtime components, tests, and styling helpers.
 */

export const palette = {
  neutral: {
    /** Figma variable: "Negro no puro" */
    ink: '#313131',
    muted: '#7C7C7C',
    canvas: '#F6F6F6',
    /** Figma variable: "--gristarjeta" (vitals & week strip cards) */
    cardGray: '#F2F3F6',
    surface: '#FFFFFF',
    border: '#E5E7EB',
    checkBorder: '#A09C9C',
    switchTrackInactive: '#D4D4D8',
    navSurface: '#F4F4FF',
  },
  accent: {
    yellow: '#F7DD90',
    yellowSoft: '#FFF2CD',
  },
  coordinator: {
    dark: '#3C60AF',
    primary: '#3968D0',
    secondary: '#3C60AF',
    border: '#B8C6E5',
    soft: '#E9F1FD',
    onPrimary: '#FFFFFF',
  },
  caregiver: {
    dark: '#64288F',
    primary: '#C077E0',
    secondary: '#9B82AD',
    border: '#D9B8E5',
    soft: '#F5EDFF',
    onPrimary: '#FFFFFF',
  },
  status: {
    danger: '#DC2626',
    dangerSoft: '#FEF2F2',
    dangerBorder: '#FECACA',
    warningHigh: '#F97316',
    warningHighSoft: '#FFF7ED',
    warningHighText: '#C2410C',
    success: '#15803D',
    successSoft: '#F0FDF4',
  },
  brandAssets: {
    /** Official dark App Store icon background from Figma (`icono`, node 664:324). */
    darkAppIconBg: '#5F288F',
    /** Figma `Inicio 1` welcome screen subtle cool mid-stop tint. */
    welcomeWashMid: '#FAFBFD',
    /** Figma `Inicio 1` welcome screen bottom blue wash accent. */
    welcomeWashAccent: '#2A8DFF',
  },
} as const;

export const fontFamilies = {
  serifRegular: 'SourceSerif4_400Regular',
  serifMedium: 'SourceSerif4_500Medium',
  serifMediumItalic: 'SourceSerif4_500Medium_Italic',
  serifSemiBold: 'SourceSerif4_600SemiBold',
  serifBold: 'SourceSerif4_700Bold',
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
} as const;

export const typographyScale = {
  title: {
    fontFamily: fontFamilies.serifMedium,
    fontSize: 32,
    lineHeight: 38,
  },
  sectionTitle: {
    fontFamily: fontFamilies.serifSemiBold,
    fontSize: 24,
    lineHeight: 30,
  },
  subtitle: {
    fontFamily: fontFamilies.serifMedium,
    fontSize: 18,
    lineHeight: 24,
  },
  body1: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 16,
    lineHeight: 22,
  },
  body2: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 12,
    lineHeight: 18,
  },
  body3: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 10,
    lineHeight: 14,
  },
} as const;

/** Exact corner radius scale from Figma (`Curvatura Esquinas`, node 664:938). */
export const radii = {
  sm: 12,
  compact: 16,
  card: 20,
  sheet: 24,
  outlined: 25,
  chip: 30,
  pill: 40,
  navBar: 57,
  full: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
} as const;

/** Icon scale from Figma (`Íconos y botones`, node 664:366). */
export const iconSizes = {
  sm: 16,
  md: 24,
  lg: 32,
  audio: 50,
} as const;

export const iconStrokes = {
  thin: 1.2,
  regular: 1.5,
  active: 2.2,
} as const;

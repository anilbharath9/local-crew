/**
 * Centralized design tokens for the Customer App (Req 55.3).
 */
export const colors = {
  brand: {
    primary: '#0B3D2E',
    primaryDeep: '#07281E',
    accent: '#F0B429',
    accentInk: '#6B4A08',
    surface: '#F6F1E8',
    ink: '#14201B',
    muted: '#5C6B63',
    danger: '#B42318',
    white: '#FFFFFF',
    line: '#E6DDD0',
    forestSoft: '#E7F3EC',
    goldSoft: '#F8E7B8',
  },
  tabs: {
    active: '#0B3D2E',
    inactive: '#8A9690',
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
} as const;

export const shadow = {
  card: {
    shadowColor: '#14201B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
} as const;

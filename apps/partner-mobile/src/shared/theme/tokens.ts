/**
 * Centralized design tokens for the Partner App (Req 55.3).
 * Visual styling lands in later feature tasks; tokens establish the contract.
 */
export const colors = {
  brand: {
    primary: '#0B3D2E',
    accent: '#F0B429',
    surface: '#F7F4EF',
    ink: '#14201B',
    muted: '#5C6B63',
    danger: '#B42318',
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

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
} as const;

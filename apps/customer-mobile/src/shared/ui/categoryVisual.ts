type CategoryVisual = {
  glyph: string;
  background: string;
  foreground: string;
};

const MATCHES: Array<[RegExp, CategoryVisual]> = [
  [/electric|wiring|switch/, { glyph: '⚡', background: '#F8E7B8', foreground: '#8A5A00' }],
  [/plumb|pipe|water/, { glyph: '💧', background: '#E3F2FD', foreground: '#0D47A1' }],
  [/clean|maid|housekeep/, { glyph: '✨', background: '#E8F5E9', foreground: '#1B5E20' }],
  [/paint/, { glyph: '🎨', background: '#FCE4EC', foreground: '#880E4F' }],
  [/ac\b|cooling|hvac|appliance/, { glyph: '❄️', background: '#E0F7FA', foreground: '#006064' }],
  [/carpent|furniture|wood/, { glyph: '🪚', background: '#FFF3E0', foreground: '#E65100' }],
  [/pest/, { glyph: '🛡️', background: '#F3E5F5', foreground: '#4A148C' }],
  [/salon|beauty|spa/, { glyph: '✂️', background: '#FCE4EC', foreground: '#AD1457' }],
  [/health|clinic|doctor|nurse/, { glyph: '✚', background: '#FFEBEE', foreground: '#B71C1C' }],
  [/photo|video/, { glyph: '📷', background: '#EDE7F6', foreground: '#4527A0' }],
  [/driv|cab|car|auto/, { glyph: '🚗', background: '#E8EAF6', foreground: '#1A237E' }],
  [/tutor|class|educat/, { glyph: '📚', background: '#E8F5E9', foreground: '#1B5E20' }],
  [/cook|chef|cater/, { glyph: '🍽️', background: '#FFF8E1', foreground: '#F57F17' }],
  [/legal|lawyer|advocat/, { glyph: '⚖️', background: '#ECEFF1', foreground: '#263238' }],
];

const FALLBACK: CategoryVisual[] = [
  { glyph: '', background: '#E7F3EC', foreground: '#0B3D2E' },
  { glyph: '', background: '#F8E7B8', foreground: '#6B4A08' },
  { glyph: '', background: '#F3E8DC', foreground: '#5C3B1E' },
  { glyph: '', background: '#E7EEF8', foreground: '#1E3A5F' },
];

export function categoryVisual(slug: string, name: string): CategoryVisual {
  const key = `${slug} ${name}`.toLowerCase();
  for (const [pattern, visual] of MATCHES) {
    if (pattern.test(key)) return visual;
  }
  const index = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0) % FALLBACK.length;
  const fallback = FALLBACK[index] ?? FALLBACK[0];
  return {
    ...fallback,
    glyph: name.trim().charAt(0).toUpperCase() || 'S',
  };
}

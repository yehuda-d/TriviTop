export const colors = {
  bgTop: '#0b1f4d',
  bgBottom: '#06122e',
  goldLight: '#fde68a',
  goldDark: '#f59e0b',
  goldBorder: '#fbbf24',
  navy: '#0b1f4d',
  nodeDone: '#1e3a8a',
  nodeLocked: 'rgba(255,255,255,0.06)',
  nodeLockedBorder: 'rgba(255,255,255,0.2)',
  text: '#fde68a',
  textMuted: 'rgba(253,230,138,0.6)',
  white: '#ffffff',
  success: '#22c55e',
  error: '#ef4444',
  card: 'rgba(255,255,255,0.06)',
};

export const fonts = {
  regular: 'Heebo_400Regular',
  bold: 'Heebo_700Bold',
  black: 'Heebo_900Black',
};

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };

export const goldGradient = [colors.goldLight, colors.goldDark] as const;
export const bgGradient = [colors.bgTop, colors.bgBottom] as const;

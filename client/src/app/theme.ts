export const darkTheme = {
  // backgrounds
  bgPage: '#080810',
  bgHeader: '#06060f',
  bgWidget: '#12122a',
  bgCard: '#0e1830',
  bgInput: '#080810',
  bgPanel: '#0a0a18',
  bgCodeBlock: '#080810',

  // text
  textPrimary: '#f0f0ff',
  textSecondary: '#c8c8f0',
  textMuted: '#9898cc',
  textSubdued: '#7070a0',
  textFaint: '#6868a0',
  textHint: '#5858a0',

  // accents (semantic)
  accentBlue: '#8babff',
  accentBlueHover: '#b0c4ff',
  accentGreen: '#5ecf96',
  accentGreenBtn: '#348f63',
  accentAmber: '#f5c842',
  accentRed: '#ff7b7b',
  accentRedBtn: '#c04040',
  accentPurple: '#b07bff',
  accentCyan: '#4dc4f5',

  // borders
  borderStd: '#363660',
  borderSubtle: '#282850',
  borderInput: '#464680',

  // misc
  scrollTrack: '#080810',
  scrollThumb: '#48486e',
  scrollThumbHover: '#6868a0',
  placeholder: '#2a2a5a',
  spinnerTrack: '#363660',
};

export const lightTheme: typeof darkTheme = {
  bgPage: '#f5f5fa',
  bgHeader: '#ffffff',
  bgWidget: '#ffffff',
  bgCard: '#eeeef8',
  bgInput: '#ffffff',
  bgPanel: '#fafafa',
  bgCodeBlock: '#eeeef8',

  textPrimary: '#1a1a2e',
  textSecondary: '#2a2a44',
  textMuted: '#4a4a70',
  textSubdued: '#6a6a90',
  textFaint: '#8080aa',
  textHint: '#9090b8',

  accentBlue: '#3355cc',
  accentBlueHover: '#2244bb',
  accentGreen: '#1d8a5e',
  accentGreenBtn: '#1d8a5e',
  accentAmber: '#a07000',
  accentRed: '#cc3333',
  accentRedBtn: '#cc3333',
  accentPurple: '#6633cc',
  accentCyan: '#0077aa',

  borderStd: '#d0d0e4',
  borderSubtle: '#e4e4f0',
  borderInput: '#b0b0cc',

  scrollTrack: '#e8e8f2',
  scrollThumb: '#b8b8d0',
  scrollThumbHover: '#9090b8',
  placeholder: '#d0d0e8',
  spinnerTrack: '#d0d0e8',
};

export type Theme = typeof darkTheme;
export type ThemeMode = 'dark' | 'light';

/**
 * Approved UI Colour Palette (Project Brief Section 3)
 * Do not introduce unrelated colours for primary buttons, navigation, cards or alerts.
 */
export const PALETTE = {
  primary: '#2563EB',      // Blue: Main buttons, active navigation, links, primary actions
  primaryHover: '#1D4ED8',
  secondary: '#0D9488',    // Teal: Secondary actions, highlights, supporting accents
  secondaryHover: '#0F766E',
  background: '#F8FAFC',   // Light slate: App/page background and subtle sections
  surface: '#FFFFFF',      // White: Cards, forms, dialogs and content surfaces
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  border: '#E2E8F0',
  danger: '#DC2626',       // Red: Destructive/error states only
  dangerBg: '#FEF2F2',
  warning: '#D97706',      // Amber: Warnings/pending states only
  warningBg: '#FFFBEB',
  successBg: '#F0FDFA',
} as const;

export const ICON_SIZE = {
  /** Inline micro actions, tree chevrons, keyframe diamonds, compact badges */
  XS: 12,
  /** Standard toolbar, header, menu, form, and context action icons */
  SM: 14,
  /** Panel tabs, popover/dialog headers, emphasized status icons */
  MD: 16,
  /** Empty states, drop zones, large preset illustrations */
  LG: 24,
} as const;

export type IconSize = (typeof ICON_SIZE)[keyof typeof ICON_SIZE];

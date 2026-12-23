/**
 * Community Feed styles.
 *
 * Every value is a semantic token from `src/theme/tokens.ts` — no raw hex, no
 * literal font size. Two measurement rules from the design brief are encoded
 * here rather than repeated per component:
 *
 *  - **Primary actions are 48px high** (`minHeight: 48`), inline secondary
 *    controls are at least 40px, and every icon-only control is 40–44px square
 *    with `hitSlop` at the call site.
 *  - **Media is never cropped to a fixed box**: the image container takes its
 *    height from the image's own aspect ratio, capped by `MAX_MEDIA_HEIGHT` in
 *    `feedModel.ts`, and the image itself uses `contain`.
 */

import { StyleSheet } from 'react-native';

import { colors, elevation, radius, spacing, typography } from '@/theme/tokens';

/** Height shared by the action row's controls, so the row reads as one rhythm. */
export const ACTION_HEIGHT = 44;

export const styles = StyleSheet.create({
  /* --------------------------------- section -------------------------------- */
  /**
   * The feed starts immediately after the stories row: no top margin of its
   * own, so the only gap is the page's small section rhythm — no composer
   * card, no heading, no duplicated spacing. Kept tight on purpose so the
   * first post is visible without scrolling.
   */
  section: { gap: spacing.md, marginTop: 0 },

  /* --------------------------------- filters -------------------------------- */
  filterRow: { flexDirection: 'row', gap: spacing.xs, paddingVertical: spacing.xs },
  filterChip: {
    borderColor: colors.colorBorder,
    borderRadius: radius.full,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  filterChipActive: {
    backgroundColor: colors.colorPrimarySubtle,
    borderColor: colors.colorPrimary,
  },
  filterChipLabel: { color: colors.colorTextSecondary },

  /* ---------------------------------- list ---------------------------------- */
  /**
   * The ONE spacing between feed cards: `spacing.sm` (8pt) - a small,
   * consistent vertical gap that separates cards without turning the feed
   * into an airy list. Every variant (image, video, project, opportunity,
   * skeleton) renders inside this one style, so the rhythm can never drift
   * per card - there are deliberately no per-card margins anywhere below.
   */
  list: { gap: spacing.sm },
  card: { overflow: 'hidden' },
  cardBody: { gap: spacing.md, padding: spacing.cardPadding },
  /** Media is inset like the text, so the card's edges stay clean. */
  mediaPad: { paddingHorizontal: spacing.cardPadding },

  /* ------------------------------- post header ------------------------------ */
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  authorBlock: { alignItems: 'flex-start', flex: 1, flexDirection: 'row', gap: spacing.md },
  authorText: { flex: 1, gap: 2 },
  authorName: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  menuButton: {
    alignItems: 'center',
    borderRadius: radius.full,
    height: ACTION_HEIGHT,
    justifyContent: 'center',
    width: ACTION_HEIGHT,
  },

  /* -------------------------------- post body ------------------------------- */
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  title: { color: colors.colorTextPrimary },
  metaList: { gap: 2 },
  bodyText: { color: colors.colorTextSecondary },
  seeMore: {
    color: colors.colorPrimary,
    fontWeight: typography.fontWeightMedium,
    minHeight: 32,
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },

  /* ---------------------------------- media --------------------------------- */
  mediaStack: { gap: spacing.sm },
  mediaFrame: {
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
    ...elevation.sm,
  },
  mediaImage: { height: '100%', width: '100%' },
  mediaCountPill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.colorOverlay,
    borderRadius: radius.full,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 28,
    paddingHorizontal: spacing.md,
  },
  mediaCountText: { color: colors.colorTextOnPrimary },
  /** A failed image must say so — an empty frame is indistinguishable from loading. */
  mediaError: {
    alignItems: 'center',
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: spacing.xs,
    justifyContent: 'center',
    minHeight: 120,
    padding: spacing.md,
  },

  /* --------------------------- immersive video stage -------------------------- */
  /**
   * The 9:16 full-bleed frame a video post renders into (Reels-style). The
   * stage — not the card — owns the playback rectangle: its `onLayout` reports
   * both the offset and the height the coordinator's slot needs, so autoplay
   * keys on the video's real rectangle rather than the card's text block.
   */
  videoStage: {
    aspectRatio: 9 / 16,
    overflow: 'hidden',
    position: 'relative' as const,
    width: '100%',
  },
  /** Absolute inset used by the stage's player and its overlay layers. */
  overlayFill: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  /** Top scrim: keeps the author row and the Connect pill legible on any frame. */
  overlayScrimTop: { height: 140, left: 0, position: 'absolute', right: 0, top: 0 },
  /** Bottom scrim: carries the caption and keeps the rail's counts readable. */
  overlayScrimBottom: { bottom: 0, height: 300, left: 0, position: 'absolute', right: 0 },

  /**
   * The author row. `right` reserves the corner where the stage's own control
   * cluster (more + mute, rendered by `PostVideo`) sits, so the name can never
   * slide under those buttons however long it gets.
   */
  overlayTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    left: spacing.md,
    position: 'absolute',
    right: 112,
    top: spacing.sm,
  },
  /** Identity tap target: avatar + name block, ≥44px as an inline secondary. */
  overlayAuthor: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: spacing.sm, minHeight: 44 },
  overlayAuthorText: { flex: 1 },
  overlayNameRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },

  /** The Connect pill: one shape, three tones, ≥48px as the card's primary action. */
  overlayPill: {
    alignItems: 'center',
    borderRadius: radius.full,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.lg,
  },
  overlayPillConnect: { backgroundColor: colors.colorPrimary },
  overlayPillPending: {
    backgroundColor: colors.colorOverlay,
    borderColor: colors.colorBorderStrong,
    borderWidth: 1,
  },
  overlayPillDone: { backgroundColor: colors.colorSuccessSubtle },

  /** The right action rail: 48×48 targets, 16px apart, clear of the caption. */
  overlayRail: {
    alignItems: 'center',
    bottom: 96,
    gap: spacing.lg,
    position: 'absolute',
    right: spacing.sm,
  },
  overlayRailAction: {
    alignItems: 'center',
    borderRadius: radius.full,
    gap: 2,
    justifyContent: 'center',
    minHeight: 48,
    width: 48,
  },
  /**
   * Counts sit mid-frame where no scrim reaches, so they carry the overlay
   * colour as a text shadow — the same 55% navy as the scrims, never a raw hex.
   */
  overlayRailCount: {
    color: colors.colorTextOnPrimary,
    textShadowColor: colors.colorOverlay,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  /** Bottom-left caption block. `right` keeps it clear of the action rail. */
  overlayCaption: {
    bottom: spacing.sm,
    gap: spacing.xs,
    left: spacing.md,
    position: 'absolute',
    right: 72,
  },
  overlayToggle: { color: colors.colorTextOnPrimary, minHeight: 32 },
  overlayTags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  /** The mixed-post entry to the image viewer: real media, real destination. */
  photosPill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.colorOverlay,
    borderRadius: radius.full,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  /** The stage's overflow button, matching the player's own top-right controls. */
  stageControl: {
    alignItems: 'center',
    backgroundColor: colors.colorOverlay,
    borderRadius: radius.full,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },

  /* --------------------------- project / achievement -------------------------- */
  detailBlock: {
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  detailRow: { flexDirection: 'row', gap: spacing.sm },
  detailLabel: {
    color: colors.colorTextTertiary,
    fontWeight: typography.fontWeightSemibold,
    letterSpacing: 0.04,
    width: 108,
  },
  detailValue: { color: colors.colorTextPrimary, flex: 1 },
  detailHeading: { color: colors.colorTextPrimary },
  techRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },

  /* --------------------------------- links ---------------------------------- */
  linksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  link: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 32,
  },
  linkLabel: { color: colors.colorPrimary, fontWeight: typography.fontWeightMedium },
  linkNote: { color: colors.colorTextTertiary },

  /* ------------------------------- action row -------------------------------- */
  actionRow: {
    alignItems: 'center',
    borderTopColor: colors.colorBorder,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
  },
  actionList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  action: {
    alignItems: 'center',
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: ACTION_HEIGHT,
    paddingHorizontal: spacing.md,
  },
  actionActive: { backgroundColor: colors.colorPrimarySubtle },
  actionLabel: { color: colors.colorTextSecondary },
  /** A busy Like button dims rather than disappearing, so the row does not reflow. */
  actionDisabled: { opacity: 0.6 },
  actionPressed: { opacity: 0.7 },
  /** The count beside an icon. Toned down so the icon stays the primary signal. */
  actionCount: { color: colors.colorTextTertiary },
  /** Local-only state must be visible, not implied (see localEngagement.ts). */
  localNote: { color: colors.colorTextTertiary },

  /* ------------------------------- empty state ------------------------------- */
  emptyState: { alignItems: 'flex-start', gap: spacing.sm },
  emptyTitle: { color: colors.colorTextPrimary },

  /* ------------------------------ media viewer ------------------------------- */
  viewerRoot: { backgroundColor: colors.colorOverlay, flex: 1 },
  viewerCounter: {
    alignSelf: 'center',
    color: colors.colorTextOnPrimary,
    fontWeight: typography.fontWeightSemibold,
  },
  viewerClose: {
    alignItems: 'center',
    backgroundColor: colors.colorOverlay,
    borderRadius: radius.full,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  viewerCloseRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  viewerStage: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  viewerImage: { height: '100%', width: '100%' },
  viewerNav: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.lg,
    justifyContent: 'center',
    paddingBottom: spacing.md,
  },
  viewerNavButton: {
    alignItems: 'center',
    backgroundColor: colors.colorBgSurface,
    borderColor: colors.colorBorder,
    borderRadius: radius.full,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  viewerCaption: { color: colors.colorTextOnPrimary, textAlign: 'center' },

  /* ------------------------------ comments sheet ----------------------------- */
  sheetBackdrop: { backgroundColor: colors.colorOverlay, flex: 1, justifyContent: 'flex-end' },
  sheetCard: {
    backgroundColor: colors.colorBgSurface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    gap: spacing.md,
    padding: spacing.cardPadding,
  },
  sheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  headerCount: { color: colors.colorTextTertiary },
  sheetBody: { gap: spacing.md },
  /** The list AND the composer lift together: `flex: 1` gives this wrapper a
   * measurable height, which is what `behavior="padding"` needs to compute its
   * lift. Without it the wrapper collapses to zero height inside the Modal and
   * the keyboard covers the composer; `flexShrink` then lets the list yield
   * space instead of pushing the composer off-screen. */
  sheetKeyboard: { flex: 1, flexShrink: 1, minHeight: 0 },
  /** Wraps the composer row so the error banner sits beneath it, both inside the
   * keyboard-avoiding view so the whole composer area lifts above the keyboard. */
  commentComposerWrapper: { gap: spacing.xs },

  /* ------------------------------ comment rows -------------------------------- */
  commentRow: { alignItems: 'flex-start', flexDirection: 'row', gap: spacing.sm },
  commentBody: { flex: 1, gap: 2 },
  commentMeta: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  /** An optimistic row is dimmed because it is not on the server yet. */
  commentPendingText: { color: colors.colorTextTertiary },
  commentComposerRow: { alignItems: 'center', justifyContent: 'center', minHeight: 72 },

  /** A pending comment row is dimmed because it is not on the server yet. */
  commentRowPending: { opacity: 0.6 },
  commentActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  commentActionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 32,
    minWidth: 56,
    paddingHorizontal: spacing.sm,
  },
  commentActionButtonDanger: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 32,
    minWidth: 56,
    paddingHorizontal: spacing.sm,
  },
  commentEditInput: {
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.colorTextPrimary,
    flex: 1,
    flexShrink: 1,
    maxHeight: 120,
    minHeight: 48,
    minWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    textAlignVertical: 'top',
    marginTop: spacing.xs,
  },
  /** Comment text wraps across lines and never breaks the layout. `numberOfLines`
   * of 0 means unlimited — long comments expand naturally. */
  commentText: { color: colors.colorTextPrimary },
  /** The composer: a 48px field and a 44px send target, per the touch rules.
   * The row never squeezes its children: the input shrinks (via `minWidth: 0`)
   * instead of pushing Send off-screen, and Send never shrinks (via
   * `flexShrink: 0`) so a long draft keeps the button tappable. */
  commentComposer: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: spacing.sm,
    minWidth: 0,
  },
  commentInput: {
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.colorTextPrimary,
    flex: 1,
    flexShrink: 1,
    maxHeight: 120,
    minHeight: 48,
    minWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    textAlignVertical: 'top',
  },
  commentSend: {
    alignItems: 'center',
    backgroundColor: colors.colorPrimary,
    borderRadius: radius.full,
    flexShrink: 0,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  /** Dimmed rather than hidden, so the row never reflows under the reader's thumb. */
  commentSendDisabled: { opacity: 0.4 },
  sheetEmpty: {
    alignItems: 'flex-start',
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  /** The composer is rendered disabled, with the reason stated beneath it. */
  sheetComposer: {
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.colorTextDisabled,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sheetComposerNote: { color: colors.colorTextTertiary },

  /* ------------------------------ engagement summary --------------------------- */
  /** Counts sit above the action row, left-aligned like the rest of the card. */
  summaryRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  summaryText: { color: colors.colorTextSecondary },
  summaryLink: { justifyContent: 'center', minHeight: 32 },
  summaryLinkText: { color: colors.colorTextSecondary },
  summaryEmpty: { color: colors.colorTextTertiary },

  /* ----------------------------- post overflow menu ---------------------------- */
  /** A centred dialog rather than a bottom sheet — it is a short action list. */
  dialogCard: {
    backgroundColor: colors.colorBgSurface,
    borderRadius: radius.sheet,
    gap: spacing.md,
    padding: spacing.cardPadding,
    ...elevation.md,
  },
  menuRow: {
    alignItems: 'center',
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'flex-start',
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  menuRowCentered: { justifyContent: 'center' },
  menuRowText: { flex: 1 },
  /** Centred backdrop for the action dialog, versus the bottom sheets. */
  dialogBackdrop: {
    backgroundColor: colors.colorOverlay,
    flex: 1,
    justifyContent: 'center',
    padding: spacing.pagePadding,
  },
  /** The confirmation's two buttons: equal width, side by side, each 48px tall. */
  confirmRow: { flexDirection: 'row', gap: spacing.md },
  confirmButton: { flex: 1 },
  /** The server's delete failure, rendered inside the dialog that caused it. */
  deleteError: { color: colors.colorDanger },
  /** The Delete row reads as destructive: red text AND red border, not colour alone. */
  menuRowDanger: { borderColor: colors.colorDanger },
  menuRowDangerText: { color: colors.colorDanger },
});

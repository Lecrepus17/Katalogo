export const HORIZONTAL_SCROLL_OVERFLOW_EPSILON = 4;

export interface HorizontalScrollMetrics {
  canScroll: boolean;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  maxScrollX: number;
  progress: number;
  thumbWidthPercent: number;
  thumbLeftPercent: number;
}

export function computeHorizontalScrollMetrics(
  containerWidth: number,
  contentWidth: number,
  scrollX: number
): HorizontalScrollMetrics {
  const safeContainer = Number.isFinite(containerWidth) ? Math.max(0, containerWidth) : 0;
  const safeContent = Number.isFinite(contentWidth) ? Math.max(0, contentWidth) : 0;
  const maxScrollX = Math.max(0, safeContent - safeContainer);
  const canScroll =
    safeContainer > 0 && safeContent > safeContainer + HORIZONTAL_SCROLL_OVERFLOW_EPSILON;
  const safeScrollX = Number.isFinite(scrollX) ? scrollX : 0;
  const clampedX = Math.min(Math.max(0, safeScrollX), maxScrollX);
  const progress = maxScrollX > 0 ? clampedX / maxScrollX : 0;
  const canScrollLeft = canScroll && clampedX > HORIZONTAL_SCROLL_OVERFLOW_EPSILON;
  const canScrollRight = canScroll && clampedX < maxScrollX - HORIZONTAL_SCROLL_OVERFLOW_EPSILON;

  const rawRatio = canScroll ? safeContainer / safeContent : 1;
  const clampedRatio = canScroll ? Math.min(0.9, Math.max(0.18, rawRatio)) : 1;
  const thumbWidthPercent = Math.round(clampedRatio * 1000) / 10;
  const thumbLeftPercent = canScroll
    ? Math.round(progress * (100 - thumbWidthPercent) * 10) / 10
    : 0;

  return {
    canScroll,
    canScrollLeft,
    canScrollRight,
    maxScrollX,
    progress,
    thumbWidthPercent,
    thumbLeftPercent,
  };
}

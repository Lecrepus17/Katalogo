import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { computeHorizontalScrollMetrics } from '../utils/horizontalScrollMetrics';

export interface HorizontalScrollViewProps extends Omit<ScrollViewProps, 'horizontal'> {
  containerStyle?: StyleProp<ViewStyle>;
  hideIndicator?: boolean;
  indicatorTestID?: string;
}

export type HorizontalScrollViewRef = React.ComponentRef<typeof ScrollView>;

export const HorizontalScrollView = forwardRef<HorizontalScrollViewRef, HorizontalScrollViewProps>(
  function HorizontalScrollView(
    {
      children,
      containerStyle,
      hideIndicator = false,
      indicatorTestID,
      onLayout,
      onContentSizeChange,
      onScroll,
      scrollEventThrottle = 16,
      showsHorizontalScrollIndicator = false,
      ...rest
    },
    ref
  ) {
    const { colors } = useTheme();
    const internalRef = useRef<HorizontalScrollViewRef | null>(null);
    const [containerWidth, setContainerWidth] = useState(0);
    const [contentWidth, setContentWidth] = useState(0);
    const [scrollX, setScrollX] = useState(0);

    useImperativeHandle(ref, () => internalRef.current as HorizontalScrollViewRef, []);

    const metrics = useMemo(
      () => computeHorizontalScrollMetrics(containerWidth, contentWidth, scrollX),
      [containerWidth, contentWidth, scrollX]
    );

    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        const nextWidth = event?.nativeEvent?.layout?.width ?? 0;
        if (nextWidth >= 0) {
          setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 0.5 ? nextWidth : prev));
        }
        onLayout?.(event);
      },
      [onLayout]
    );

    const handleContentSizeChange = useCallback(
      (w: number, h: number) => {
        if (typeof w === 'number' && w >= 0) {
          setContentWidth((prev) => (Math.abs(prev - w) > 0.5 ? w : prev));
        }
        onContentSizeChange?.(w, h);
      },
      [onContentSizeChange]
    );

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const ne = event?.nativeEvent;
        if (ne) {
          const nextX = ne.contentOffset?.x ?? 0;
          setScrollX((prev) => (Math.abs(prev - nextX) > 0.5 ? nextX : prev));
          const lw = ne.layoutMeasurement?.width;
          if (typeof lw === 'number' && lw > 0) {
            setContainerWidth((prev) => (Math.abs(prev - lw) > 0.5 ? lw : prev));
          }
          const cw = ne.contentSize?.width;
          if (typeof cw === 'number' && cw > 0) {
            setContentWidth((prev) => (Math.abs(prev - cw) > 0.5 ? cw : prev));
          }
        }
        onScroll?.(event);
      },
      [onScroll]
    );

    const scrollByStep = (direction: -1 | 1) => {
      const step = Math.max(160, Math.round(containerWidth * 0.7));
      const nextX = Math.max(0, Math.min(metrics.maxScrollX, scrollX + direction * step));
      internalRef.current?.scrollTo({ x: nextX, animated: true });
      setScrollX(nextX);
    };

    const showDesktopArrows = Platform.OS === 'web' && metrics.canScroll;

    return (
      <View style={[styles.container, containerStyle]}>
        <View style={styles.scrollRow}>
          {showDesktopArrows && metrics.canScrollLeft ? (
            <TouchableOpacity
              testID="horizontal-scroll-left-btn"
              onPress={() => scrollByStep(-1)}
              accessibilityLabel="Rolar para a esquerda"
              style={[
                styles.arrowBtn,
                styles.arrowLeft,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="chevron-back" size={14} color={colors.text} />
            </TouchableOpacity>
          ) : null}

          <ScrollView
            ref={internalRef}
            horizontal
            showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
            scrollEventThrottle={scrollEventThrottle}
            onLayout={handleLayout}
            onContentSizeChange={handleContentSizeChange}
            onScroll={handleScroll}
            {...rest}
          >
            {children}
          </ScrollView>

          {showDesktopArrows && metrics.canScrollRight ? (
            <TouchableOpacity
              testID="horizontal-scroll-right-btn"
              onPress={() => scrollByStep(1)}
              accessibilityLabel="Rolar para a direita"
              style={[
                styles.arrowBtn,
                styles.arrowRight,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="chevron-forward" size={14} color={colors.text} />
            </TouchableOpacity>
          ) : null}
        </View>

        {!hideIndicator && metrics.canScroll ? (
          <View
            testID={indicatorTestID}
            style={[styles.track, { backgroundColor: colors.border }]}
          >
            <View
              style={[
                styles.thumb,
                {
                  backgroundColor: colors.primary,
                  width: `${metrics.thumbWidthPercent}%`,
                  left: `${metrics.thumbLeftPercent}%`,
                },
              ]}
            />
          </View>
        ) : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: { width: '100%' },
  scrollRow: { position: 'relative', justifyContent: 'center' },
  arrowBtn: {
    position: 'absolute',
    zIndex: 5,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: { left: 2 },
  arrowRight: { right: 2 },
  track: {
    height: 3,
    borderRadius: 999,
    marginTop: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: 999,
  },
});

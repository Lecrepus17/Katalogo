import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { hexToRgba, useTheme } from '../theme';

const PAPER_GRAIN_SVG_URI =
  'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27160%27 height=%27160%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.78%27 numOctaves=%273%27 stitchTiles=%27stitch%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23n)%27/%3E%3C/svg%3E")';

/**
 * Fundo atmosférico em gradiente reativo ao tema, modo (Claro/Escuro) e estilo gráfico ativo.
 * - Web/PC: CSS radial-gradient + linear-gradient + padrões (`grain`, `scanlines`, `grid`, `dots`, `stripes`).
 * - Android/iOS (Hermes): gradiente linear leve + orbes concêntricos sem blur custoso de GPU.
 */
export const AtmosphericBackground = React.memo(function AtmosphericBackground() {
  const { colors, isDark, visualStyle } = useTheme();
  const g = visualStyle.gradient;

  if (Platform.OS === 'web') {
    const webStyle: Record<string, any> = {
      backgroundColor: colors.background,
      backgroundImage: g.webCssBackground,
    };

    const overlayStyle: Record<string, any> | null =
      g.bgPattern === 'grain'
        ? {
            backgroundImage: PAPER_GRAIN_SVG_URI,
            opacity: isDark ? 0.045 : 0.07,
            mixBlendMode: isDark ? 'overlay' : 'multiply',
          }
        : g.bgPattern === 'scanlines'
        ? {
            backgroundImage: isDark
              ? 'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 4px)'
              : 'repeating-linear-gradient(0deg, rgba(0,0,0,0.035) 0px, rgba(0,0,0,0.035) 1px, transparent 1px, transparent 4px)',
          }
        : g.bgPattern === 'grid'
        ? {
            backgroundImage: isDark
              ? 'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)'
              : 'linear-gradient(rgba(60,48,32,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(60,48,32,0.08) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }
        : g.bgPattern === 'dots'
        ? {
            backgroundImage: isDark
              ? 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)'
              : 'radial-gradient(rgba(45,40,32,0.12) 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }
        : g.bgPattern === 'stripes'
        ? {
            backgroundImage: isDark
              ? 'repeating-linear-gradient(135deg, rgba(255,255,255,0.028) 0px, rgba(255,255,255,0.028) 1px, transparent 1px, transparent 8px)'
              : 'repeating-linear-gradient(135deg, rgba(15,23,42,0.032) 0px, rgba(15,23,42,0.032) 1px, transparent 1px, transparent 8px)',
          }
        : null;

    return (
      <View
        pointerEvents="none"
        testID="atmospheric-background"
        style={[StyleSheet.absoluteFill, webStyle]}
      >
        {overlayStyle ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, overlayStyle]} />
        ) : null}
      </View>
    );
  }

  // Android / iOS nativo (Hermes): gradiente linear + orbes concêntricos leves a 60 FPS
  const showOrbs = g.topOrbOpacity > 0 || g.bottomOrbOpacity > 0;
  const nativeGradientStyle: Record<string, any> = showOrbs
    ? {
        backgroundColor: g.baseEnd,
        experimental_backgroundImage: `linear-gradient(180deg, ${g.baseStart} 0%, ${g.baseEnd} 70%)`,
      }
    : {
        backgroundColor: g.baseEnd,
      };

  const isTopRight = g.topOrbAlign === 'right';

  return (
    <View
      pointerEvents="none"
      testID="atmospheric-background"
      style={[StyleSheet.absoluteFill, nativeGradientStyle, styles.nativeClip]}
    >
      {showOrbs ? (
        <>
          <View
            style={[
              styles.orbOuter,
              isTopRight ? styles.posTopRight : styles.posTopLeft,
              { backgroundColor: hexToRgba(g.topOrbColor, g.topOrbOpacity * 0.28) },
            ]}
          />
          <View
            style={[
              styles.orbMid,
              isTopRight ? styles.posTopRightMid : styles.posTopLeftMid,
              { backgroundColor: hexToRgba(g.topOrbColor, g.topOrbOpacity * 0.42) },
            ]}
          />
          <View
            style={[
              styles.orbCore,
              isTopRight ? styles.posTopRightCore : styles.posTopLeftCore,
              { backgroundColor: hexToRgba(g.topOrbColor, g.topOrbOpacity * 0.45) },
            ]}
          />

          <View
            style={[
              styles.orbBottomOuter,
              isTopRight ? styles.posBottomLeft : styles.posBottomRight,
              { backgroundColor: hexToRgba(g.bottomOrbColor, g.bottomOrbOpacity * 0.35) },
            ]}
          />
          <View
            style={[
              styles.orbBottomCore,
              isTopRight ? styles.posBottomLeftCore : styles.posBottomRightCore,
              { backgroundColor: hexToRgba(g.bottomOrbColor, g.bottomOrbOpacity * 0.5) },
            ]}
          />
        </>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  nativeClip: {
    overflow: 'hidden',
  },
  orbOuter: {
    position: 'absolute',
    width: 440,
    height: 440,
    borderRadius: 9999,
  },
  orbMid: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 9999,
  },
  orbCore: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 9999,
  },
  posTopLeft: { top: -180, left: -160 },
  posTopLeftMid: { top: -100, left: -80 },
  posTopLeftCore: { top: -35, left: -15 },
  posTopRight: { top: -180, right: -160 },
  posTopRightMid: { top: -100, right: -80 },
  posTopRightCore: { top: -35, right: -15 },
  orbBottomOuter: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 9999,
  },
  orbBottomCore: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 9999,
  },
  posBottomRight: { bottom: -170, right: -150 },
  posBottomRightCore: { bottom: -65, right: -45 },
  posBottomLeft: { bottom: -170, left: -150 },
  posBottomLeftCore: { bottom: -65, left: -45 },
});

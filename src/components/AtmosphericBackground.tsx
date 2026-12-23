import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';

const PAPER_GRAIN_SVG_URI =
  'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27160%27 height=%27160%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.78%27 numOctaves=%273%27 stitchTiles=%27stitch%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23n)%27/%3E%3C/svg%3E")';

/**
 * Fundo atmosférico em gradiente reativo ao tema, modo (Claro/Escuro) e estilo gráfico ativo.
 * - Web/PC: CSS radial-gradient + linear-gradient + padrões (`grain`, `scanlines`, `grid`, `dots`, `stripes`).
 * - Android/iOS (RN 0.88+ New Arch): shaders nativos `backgroundImage` (`RadialGradient` + `LinearGradient`)
 *   suaves por hardware, sem Views circulares sobrepostas.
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

  // Android / iOS nativo (RN 0.88+): shaders reais via backgroundImage (RadialGradient + LinearGradient)
  const hasGradient = Boolean(g.webCssBackground && g.webCssBackground !== 'none');
  const nativeGradientStyle: Record<string, any> = {
    backgroundColor: g.baseEnd,
    backgroundImage: hasGradient ? g.webCssBackground : undefined,
  };

  return (
    <View
      pointerEvents="none"
      testID="atmospheric-background"
      style={[StyleSheet.absoluteFill, nativeGradientStyle]}
    />
  );
});

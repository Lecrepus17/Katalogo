import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

interface TabMeta {
  label: string;
  icon: string;
  activeIcon: string;
}

const TAB_META: Record<string, TabMeta> = {
  index: { label: 'Prateleira', icon: 'grid-outline', activeIcon: 'grid' },
  'check-add': { label: 'Catalogar', icon: 'add-circle-outline', activeIcon: 'add-circle' },
  collections: { label: 'Coleções', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  settings: { label: 'Ajustes', icon: 'settings-outline', activeIcon: 'settings' },
};

export interface CustomBottomTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string; params?: any }>;
  };
  navigation?: {
    emit?: (event: any) => any;
    navigate?: (name: string) => void;
  };
  emitter?: {
    emit?: (event: any) => any;
  };
  navigateToTab?: (routeKey: string) => void;
  insets?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };
  [key: string]: any;
}

export function isLandscapeViewport(width: number, height: number): boolean {
  return width > height && height < 500;
}

export const CustomBottomTabBar: React.FC<CustomBottomTabBarProps> = ({
  state,
  navigation,
  emitter,
  navigateToTab,
  insets: propInsets,
}) => {
  const { colors, isDark, visualStyle, visualStyleId } = useTheme();
  const router = useRouter();
  const safeInsets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const isLandscape = isLandscapeViewport(width, height);
  const rawBottom = propInsets?.bottom ?? safeInsets.bottom ?? 0;
  const bottomInset =
    Platform.OS === 'web'
      ? 0
      : isLandscape
      ? 0
      : Math.max(rawBottom, Platform.OS === 'android' ? 8 : 4);

  const isFloating = visualStyle.flags.useFloatingTabBar;
  const isNeoBrutal = visualStyleId === 'neo_brutal';
  const isArcade = visualStyleId === 'arcade_crt';
  const isMuseu = visualStyleId === 'museu_galeria';
  const isEInk = visualStyleId === 'e_ink';
  const isMetal = visualStyleId === 'metal_escovado';
  const isCaderno = visualStyleId === 'caderno_colecionador';
  const isPolaroid = visualStyleId === 'polaroid_retro';
  const isEtiqueta = visualStyleId === 'etiqueta_mercado';

  const tabHeight = isLandscape ? 42 : isEtiqueta ? 54 + bottomInset : 58 + bottomInset;

  const containerStyle: Record<string, any> = isFloating
    ? {
        backgroundColor: visualStyle.surfaces.tabBarBg,
        borderColor: visualStyle.surfaces.borderStrong,
        borderWidth: 1,
        borderTopWidth: 1,
        borderTopColor: visualStyle.surfaces.topHighlightColor || visualStyle.surfaces.borderStrong,
        borderRadius: isLandscape ? 16 : visualStyle.radii.tabBar,
        marginHorizontal: isLandscape ? 10 : 12,
        marginBottom: Platform.OS === 'web' ? 10 : Math.max(bottomInset, 8),
        height: isLandscape ? 44 : 58,
        paddingTop: 2,
        paddingBottom: 2,
        maxWidth: 720,
        alignSelf: 'center',
        width: width > 744 ? 720 : undefined,
        ...(Platform.OS === 'web' && visualStyle.surfaces.webBackdropBlur
          ? { backdropFilter: visualStyle.surfaces.webBackdropBlur }
          : {}),
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: isDark ? 0.32 : 0.12,
        shadowRadius: 16,
        elevation: 10,
      }
    : {
        backgroundColor: visualStyle.surfaces.tabBarBg,
        borderTopColor:
          isNeoBrutal || isEInk || isMuseu
            ? visualStyle.surfaces.borderStrong
            : isArcade
            ? colors.primary
            : isMetal && visualStyle.surfaces.topHighlightColor
            ? visualStyle.surfaces.topHighlightColor
            : colors.border,
        borderTopWidth: isNeoBrutal || isEInk || isArcade ? 2 : isMuseu ? 1.5 : 1,
        borderStyle: isArcade ? 'dashed' : 'solid',
        height: tabHeight,
        paddingTop: isLandscape ? 2 : 6,
        paddingBottom: bottomInset,
      };

  const routes = state?.routes || [];
  const activeIndex = state?.index ?? 0;

  return (
    <View
      testID="custom-bottom-tab-bar"
      style={
        isFloating
          ? [styles.floatingOuter, { backgroundColor: colors.background }]
          : undefined
      }
    >
      <View style={[styles.container, containerStyle]}>
        {routes.map((route, idx) => {
          const isFocused = idx === activeIndex;
          const meta = TAB_META[route.name] || {
            label: route.name,
            icon: 'ellipse-outline',
            activeIcon: 'ellipse',
          };

          const onPress = () => {
            if (isFocused) return;
            const emitFn = emitter?.emit ?? navigation?.emit;
            const event = emitFn
              ? emitFn({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })
              : undefined;
            if (event?.defaultPrevented) return;

            if (typeof navigateToTab === 'function' && route.key) {
              navigateToTab(route.key);
            } else if (navigation?.navigate) {
              navigation.navigate(route.name);
            } else {
              router.navigate(
                (route.name === 'index' ? '/' : `/(tabs)/${route.name}`) as any
              );
            }
          };

          const labelText = isArcade
            ? `[${meta.label.toUpperCase()}]`
            : isMuseu || isNeoBrutal
            ? meta.label.toUpperCase()
            : meta.label;

          const activePillStyle =
            isFloating && isFocused
              ? {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primary,
                  borderWidth: 1,
                  borderRadius: 14,
                  paddingHorizontal: isLandscape ? 10 : 12,
                  paddingVertical: isLandscape ? 2 : 4,
                }
              : isNeoBrutal && isFocused
              ? {
                  backgroundColor: colors.primary,
                  borderColor: visualStyle.surfaces.borderStrong,
                  borderWidth: 1.5,
                  borderRadius: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 3,
                }
              : isPolaroid && isFocused
              ? {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primary,
                  borderWidth: 1,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 3,
                }
              : undefined;

          const activeIconColor =
            isNeoBrutal && isFocused ? visualStyle.surfaces.onPrimary : colors.primary;
          const activeLabelColor =
            isNeoBrutal && isFocused
              ? visualStyle.surfaces.onPrimary
              : isMuseu || isCaderno || isEInk
              ? colors.text
              : colors.primary;

          const labelFont =
            isArcade || isMuseu || isCaderno
              ? visualStyle.fonts.mono
              : isEtiqueta
              ? visualStyle.fonts.mono
              : undefined;

          return (
            <TouchableOpacity
              key={route.key || route.name}
              testID={`tab-button-${route.name}`}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={meta.label}
              onPress={onPress}
              activeOpacity={0.78}
              style={[styles.tabBtn, isLandscape && styles.tabBtnLandscape]}
            >
              <View style={[styles.tabInner, activePillStyle]}>
                {(isMuseu || isEInk || isMetal) && isFocused ? (
                  <View
                    style={[
                      styles.topBarIndicator,
                      {
                        backgroundColor: colors.primary,
                        height: isEInk ? 3 : 2.5,
                      },
                    ]}
                  />
                ) : null}

                <View style={styles.iconWrap}>
                  <Ionicons
                    name={(isFocused ? meta.activeIcon : meta.icon) as any}
                    size={isLandscape ? 17 : isEtiqueta ? 19 : 21}
                    color={isFocused ? activeIconColor : colors.textMuted}
                  />
                  {isCaderno && isFocused ? (
                    <View style={[styles.diamondDot, { backgroundColor: colors.primary }]} />
                  ) : null}
                </View>

                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    {
                      color: isFocused ? activeLabelColor : colors.textMuted,
                      fontWeight: isFocused ? '800' : '600',
                      fontFamily: labelFont,
                      fontSize: isLandscape
                        ? 8.5
                        : isArcade
                        ? 8.5
                        : isMuseu || isNeoBrutal
                        ? 9.5
                        : 10.5,
                      letterSpacing: isArcade || isMuseu ? 0.4 : 0,
                    },
                  ]}
                >
                  {labelText}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingOuter: {
    paddingTop: 6,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  tabBtnLandscape: {
    paddingVertical: 0,
  },
  tabInner: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '96%',
    gap: 2,
  },
  topBarIndicator: {
    position: 'absolute',
    top: -8,
    width: 24,
    borderRadius: 1,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  diamondDot: {
    position: 'absolute',
    bottom: -3,
    width: 5,
    height: 5,
    transform: [{ rotate: '45deg' }],
  },
  label: {
    textAlign: 'center',
  },
});

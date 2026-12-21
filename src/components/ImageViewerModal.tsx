import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWebEscapeClose } from '../utils/webKeyboardShortcuts';

export interface ImageViewerItem {
  uri: string;
  label?: string;
}

interface ImageViewerModalProps {
  visible: boolean;
  images: ImageViewerItem[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

/**
 * Visualizador de imagem em tela cheia (compatível com Android Hermes, iOS e Web PWA).
 * Exibe a foto inteira sem cortes (`resizeMode="contain"`) e fecha com o botão Voltar do Android.
 */
export function ImageViewerModal({
  visible,
  images,
  initialIndex = 0,
  title,
  onClose,
}: ImageViewerModalProps) {
  const safeMax = Math.max(0, images.length - 1);
  const clampedInitial = Math.min(Math.max(0, initialIndex), safeMax);
  const [currentIndex, setCurrentIndex] = useState(clampedInitial);
  const [zoomScale, setZoomScale] = useState<1 | 2 | 3>(1);
  const lastTapRef = useRef<number>(0);
  const { width: winWidth, height: winHeight } = useWindowDimensions();

  useEffect(() => {
    if (visible) {
      setCurrentIndex(Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)));
      setZoomScale(1);
    }
  }, [visible, initialIndex, images.length]);

  useEffect(() => {
    setZoomScale(1);
  }, [currentIndex]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    const handleZoomIn = () => {
    setZoomScale((prev) => (prev === 1 ? 2 : 3));
  };

  const handleZoomOut = () => {
    setZoomScale((prev) => (prev === 3 ? 2 : 1));
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setZoomScale((prev) => (prev === 1 ? 2 : 1));
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  };

  const stageW = Math.max(260, winWidth - 24);
  const stageH = Math.max(260, winHeight - 190);

  return () => sub.remove();
  }, [visible, onClose]);

  useWebEscapeClose(visible, onClose);

  const activeImage = images[currentIndex];
  const hasMultiple = images.length > 1;

  const handlePrev = () => {
    if (!hasMultiple) return;
    setCurrentIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    setCurrentIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
  };

  const handleZoomIn = () => {
    setZoomScale((prev) => (prev === 1 ? 2 : 3));
  };

  const handleZoomOut = () => {
    setZoomScale((prev) => (prev === 3 ? 2 : 1));
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setZoomScale((prev) => (prev === 1 ? 2 : 1));
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  };

  const stageW = Math.max(260, winWidth - 24);
  const stageH = Math.max(260, winHeight - 190);

  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {title || activeImage?.label || 'Visualizar foto'}
            </Text>
            {hasMultiple ? (
              <Text style={styles.counter}>
                {currentIndex + 1} / {images.length}
                {activeImage?.label && title ? ` • ${activeImage.label}` : ''}
              </Text>
            ) : activeImage?.label && title ? (
              <Text style={styles.counter}>{activeImage.label}</Text>
            ) : null}
          </View>

          <TouchableOpacity
            testID="image-viewer-close-btn"
            onPress={onClose}
            accessibilityLabel="Fechar visualização"
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={26} color="#F8FAFC" />
          </TouchableOpacity>
        </View>

        <View style={styles.imageStage}>
          {activeImage?.uri ? (
            zoomScale > 1 ? (
              <ScrollView
                style={styles.zoomScroll}
                contentContainerStyle={styles.zoomScrollContent}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                maximumZoomScale={3}
                minimumZoomScale={1}
              >
                <ScrollView
                  horizontal
                  contentContainerStyle={styles.zoomScrollContent}
                  showsHorizontalScrollIndicator={false}
                >
                  <Pressable onPress={handleDoubleTap}>
                    <Image
                      source={{ uri: activeImage.uri }}
                      style={{
                        width: stageW * zoomScale,
                        height: stageH * zoomScale,
                      }}
                      resizeMode="contain"
                    />
                  </Pressable>
                </ScrollView>
              </ScrollView>
            ) : (
              <Pressable onPress={handleDoubleTap} style={styles.tapStage}>
                <Image
                  source={{ uri: activeImage.uri }}
                  style={styles.fullImage}
                  resizeMode="contain"
                />
              </Pressable>
            )
          ) : (
            <View style={styles.emptyWrap}>
              <Ionicons name="image-outline" size={48} color="#64748B" />
              <Text style={styles.emptyText}>Imagem indisponível</Text>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          {hasMultiple ? (
            <TouchableOpacity
              testID="image-viewer-prev-btn"
              onPress={handlePrev}
              style={styles.navBtn}
            >
              <Ionicons name="chevron-back" size={20} color="#F8FAFC" />
              <Text style={styles.navText}>Anterior</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.navSpacer} />
          )}

          <View style={styles.zoomControls}>
            <TouchableOpacity
              testID="image-viewer-zoom-out-btn"
              disabled={zoomScale === 1}
              onPress={handleZoomOut}
              style={[styles.zoomBtn, zoomScale === 1 && styles.zoomBtnDisabled]}
            >
              <Ionicons name="remove" size={18} color="#F8FAFC" />
            </TouchableOpacity>
            <TouchableOpacity
              testID="image-viewer-zoom-reset-btn"
              onPress={() => setZoomScale(zoomScale === 1 ? 2 : 1)}
              style={styles.zoomLabelBtn}
            >
              <Text style={styles.zoomLabelText}>{zoomScale}×</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="image-viewer-zoom-in-btn"
              disabled={zoomScale === 3}
              onPress={handleZoomIn}
              style={[styles.zoomBtn, zoomScale === 3 && styles.zoomBtnDisabled]}
            >
              <Ionicons name="add" size={18} color="#F8FAFC" />
            </TouchableOpacity>
          </View>

          {hasMultiple ? (
            <TouchableOpacity
              testID="image-viewer-next-btn"
              onPress={handleNext}
              style={styles.navBtn}
            >
              <Text style={styles.navText}>Próxima</Text>
              <Ionicons name="chevron-forward" size={20} color="#F8FAFC" />
            </TouchableOpacity>
          ) : (
            <View style={styles.navSpacer} />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#05070B',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.18)',
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  counter: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  tapStage: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomScroll: {
    flex: 1,
    width: '100%',
  },
  zoomScrollContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  emptyWrap: {
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.18)',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  navSpacer: {
    width: 64,
  },
  navText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  zoomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  zoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnDisabled: {
    opacity: 0.4,
  },
  zoomLabelBtn: {
    paddingHorizontal: 6,
    minWidth: 36,
    alignItems: 'center',
  },
  zoomLabelText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
});

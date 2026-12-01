import React, { useState, useEffect } from "react";
import {
  View,
  Pressable,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
} from "react-native";
import { X, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useTheme } from "../contexts/ThemeContext";
import { resolveFileUrl, resolveFileUrls } from "../lib/files";
import { AppImage } from "./AppImage";

interface PostImageGalleryProps {
  images?: string[];
  fallbackImageUrl?: string;
  onPressImage?: (index: number) => void;
}

export function PostImageGallery({
  images,
  fallbackImageUrl,
  onPressImage,
}: PostImageGalleryProps) {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  // Consolidate images into a clean array of valid URLs
  const imageList = React.useMemo(() => {
    if (Array.isArray(images) && images.length > 0) {
      return resolveFileUrls(images);
    }
    if (fallbackImageUrl) {
      const resolved = resolveFileUrl(fallbackImageUrl);
      return resolved ? [resolved] : [];
    }
    return [];
  }, [images, fallbackImageUrl]);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [singleAspect, setSingleAspect] = useState<number | null>(null);

  useEffect(() => {
    setSingleAspect(null);
  }, [imageList[0]]);

  // Keyboard navigation on Web (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    if (Platform.OS !== "web" || lightboxIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev !== null && prev < imageList.length - 1 ? prev + 1 : prev
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIndex, imageList.length]);

  if (imageList.length === 0) {
    return null;
  }

  const handleImagePress = (index: number) => {
    if (onPressImage) {
      onPressImage(index);
    } else {
      setLightboxIndex(index);
    }
  };

  const count = imageList.length;
  const isDesktop = Platform.OS === "web" && windowWidth >= 768;
  const maxSingleHeight = isDesktop ? 520 : 420;
  const clampedSingleAspect = singleAspect ? Math.max(0.55, Math.min(2.2, singleAspect)) : 4 / 3;
  const isPortraitOrSquare = singleAspect !== null && singleAspect < 1.25;

  return (
    <View style={styles.container}>
      {/* 1 Photo Layout (Adapts to natural aspect ratio without cropping portrait/square) */}
      {count === 1 && (
        <Pressable
          onPress={() => handleImagePress(0)}
          accessibilityRole="button"
          accessibilityLabel="View photo in fullscreen"
          style={[
            styles.singleWrapper,
            {
              borderColor: colors.border,
              backgroundColor: colors.surfaceSunken,
              aspectRatio: clampedSingleAspect,
              maxHeight: maxSingleHeight,
              position: "relative",
            },
          ]}
        >
          {isPortraitOrSquare && (
            <>
              <AppImage
                source={{ uri: imageList[0] }}
                style={[
                  {
                    position: "absolute",
                    top: 0,
                    right: 0,
                    bottom: 0,
                    left: 0,
                    transform: [{ scale: 1.15 }],
                  },
                  Platform.OS === "web" ? ({ filter: "blur(24px) brightness(0.78)" } as any) : undefined,
                ]}
                contentFit="cover"
                blurRadius={Platform.OS === "web" ? undefined : 24}
              />
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  backgroundColor: "rgba(0, 0, 0, 0.16)",
                }}
              />
            </>
          )}
          <AppImage
            source={{ uri: imageList[0] }}
            style={styles.singleImage}
            contentFit={isPortraitOrSquare ? "contain" : "cover"}
            onLoad={(e: any) => {
              const w = e?.source?.width ?? e?.nativeEvent?.source?.width;
              const h = e?.source?.height ?? e?.nativeEvent?.source?.height;
              if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) {
                setSingleAspect(w / h);
              }
            }}
          />
        </Pressable>
      )}

      {/* 2 Photos Layout (Side by Side) */}
      {count === 2 && (
        <View style={styles.row}>
          {imageList.map((uri, idx) => (
            <Pressable
              key={uri + idx}
              onPress={() => handleImagePress(idx)}
              accessibilityRole="button"
              accessibilityLabel={`View photo ${idx + 1} of 2`}
              style={[
                styles.halfWrapper,
                { borderColor: colors.border, height: isDesktop ? 260 : 210 },
              ]}
            >
              <AppImage
                source={{ uri }}
                style={styles.fillImage}
                contentFit="cover"
              />
            </Pressable>
          ))}
        </View>
      )}

      {/* 3 Photos Layout (1 Top Hero + 2 Bottom Split) */}
      {count === 3 && (
        <View style={styles.column}>
          <Pressable
            onPress={() => handleImagePress(0)}
            accessibilityRole="button"
            accessibilityLabel="View photo 1 of 3"
            style={[
              styles.topHeroWrapper,
              { borderColor: colors.border, height: isDesktop ? 240 : 180 },
            ]}
          >
            <AppImage
              source={{ uri: imageList[0] }}
              style={styles.fillImage}
              contentFit="cover"
            />
          </Pressable>
          <View style={styles.row}>
            {imageList.slice(1, 3).map((uri, idx) => (
              <Pressable
                key={uri + idx}
                onPress={() => handleImagePress(idx + 1)}
                accessibilityRole="button"
                accessibilityLabel={`View photo ${idx + 2} of 3`}
                style={[
                  styles.halfWrapper,
                  { borderColor: colors.border, height: isDesktop ? 170 : 130 },
                ]}
              >
                <AppImage
                  source={{ uri }}
                  style={styles.fillImage}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* 4 Photos Layout (2x2 Quad Collage) */}
      {count >= 4 && (
        <View style={styles.column}>
          <View style={styles.row}>
            {imageList.slice(0, 2).map((uri, idx) => (
              <Pressable
                key={uri + idx}
                onPress={() => handleImagePress(idx)}
                accessibilityRole="button"
                accessibilityLabel={`View photo ${idx + 1} of 4`}
                style={[
                  styles.halfWrapper,
                  { borderColor: colors.border, height: isDesktop ? 180 : 135 },
                ]}
              >
                <AppImage
                  source={{ uri }}
                  style={styles.fillImage}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            {imageList.slice(2, 4).map((uri, idx) => (
              <Pressable
                key={uri + idx}
                onPress={() => handleImagePress(idx + 2)}
                accessibilityRole="button"
                accessibilityLabel={`View photo ${idx + 3} of 4`}
                style={[
                  styles.halfWrapper,
                  { borderColor: colors.border, height: isDesktop ? 180 : 135 },
                ]}
              >
                <AppImage
                  source={{ uri }}
                  style={styles.fillImage}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Fullscreen Lightbox Modal */}
      {lightboxIndex !== null && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setLightboxIndex(null)}
        >
          <View style={styles.lightboxBackdrop}>
            {/* Top Bar with Counter & Close */}
            <View style={styles.lightboxTopBar}>
              <Text style={styles.lightboxCounter}>
                {lightboxIndex + 1} / {imageList.length}
              </Text>
              <TouchableOpacity
                onPress={() => setLightboxIndex(null)}
                style={styles.lightboxCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close photo viewer"
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <X size={22} color="#FFFFFF" strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            {/* Main Full-Size Image Container */}
            <View style={styles.lightboxImageContainer}>
              <AppImage
                source={{ uri: imageList[lightboxIndex] }}
                style={styles.lightboxImage}
                contentFit="contain"
              />

              {/* Navigation Chevrons */}
              {imageList.length > 1 && lightboxIndex > 0 && (
                <TouchableOpacity
                  onPress={() => setLightboxIndex((i) => (i !== null ? i - 1 : 0))}
                  style={[styles.lightboxNavBtn, styles.lightboxNavLeft]}
                  accessibilityRole="button"
                  accessibilityLabel="Previous photo"
                >
                  <ChevronLeft size={30} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>
              )}

              {imageList.length > 1 && lightboxIndex < imageList.length - 1 && (
                <TouchableOpacity
                  onPress={() => setLightboxIndex((i) => (i !== null ? i + 1 : 0))}
                  style={[styles.lightboxNavBtn, styles.lightboxNavRight]}
                  accessibilityRole="button"
                  accessibilityLabel="Next photo"
                >
                  <ChevronRight size={30} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 14,
    marginBottom: 12,
  },
  singleWrapper: {
    width: "100%",
    alignSelf: "center",
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
  },
  singleImage: {
    width: "100%",
    height: "100%",
  },
  row: {
    flexDirection: "row",
    gap: 6,
  },
  column: {
    flexDirection: "column",
    gap: 6,
  },
  topHeroWrapper: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: "#1E293B",
  },
  halfWrapper: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: "#1E293B",
  },
  fillImage: {
    width: "100%",
    height: "100%",
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(10, 10, 15, 0.94)",
    justifyContent: "space-between",
  },
  lightboxTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 54 : 20,
    paddingBottom: 14,
    zIndex: 10,
  },
  lightboxCounter: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  lightboxCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxImageContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
  },
  lightboxImage: {
    width: "100%",
    height: "100%",
  },
  lightboxNavBtn: {
    position: "absolute",
    top: "46%",
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 15,
  },
  lightboxNavLeft: {
    left: 16,
  },
  lightboxNavRight: {
    right: 16,
  },
});


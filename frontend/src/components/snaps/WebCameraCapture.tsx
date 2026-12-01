import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, useWindowDimensions } from "react-native";
import { Camera, RefreshCw, RotateCcw, Check, X } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { RADIUS, SPACE } from "../../lib/tokens";

interface WebCameraCaptureProps {
  onCaptured: (media: { uri: string; name: string; type: string }) => void;
  onCancel: () => void;
}

/**
 * Live browser webcam capture for Quick Snap on web.
 * expo-image-picker's launchCameraAsync falls back to a file picker on web,
 * so we use navigator.mediaDevices.getUserMedia directly.
 */
export default function WebCameraCapture({ onCaptured, onCancel }: WebCameraCaptureProps) {
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const viewportHeight = Math.max(280, Math.min(540, Math.round(windowHeight * 0.56)));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ uri: string; name: string; type: string } | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (preview) return;
    let cancelled = false;

    async function startCamera() {
      setInitializing(true);
      setError(null);
      stopStream();

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setError("Camera is not supported in this browser or context (HTTPS required).");
        setInitializing(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        if (!cancelled) {
          const msg =
            err?.name === "NotAllowedError"
              ? "Camera access was denied. Please allow camera permission in your browser."
              : err?.name === "NotFoundError"
              ? "No camera device was found."
              : err?.message || "Could not open camera.";
          setError(msg);
        }
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, preview]);

  useEffect(() => {
    return () => {
      if (preview?.uri) URL.revokeObjectURL(preview.uri);
    };
  }, [preview?.uri]);

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const uri = URL.createObjectURL(blob);
        stopStream();
        setPreview({
          uri,
          name: `snap-${Date.now()}.jpg`,
          type: "image/jpeg",
        });
      },
      "image/jpeg",
      0.9
    );
  };

  if (preview) {
    return (
      <View style={styles.wrap}>
        <View style={[styles.viewport, { height: viewportHeight, backgroundColor: "#000", borderColor: colors.border }]}>
          <img
            src={preview.uri}
            alt="Captured snap"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </View>
        <View style={styles.controlsRow}>
          <TouchableOpacity
            onPress={() => setPreview(null)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Retake photo"
            style={[styles.secondaryBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
          >
            <RotateCcw size={16} color={colors.ink} />
            <Text style={[styles.btnText, { color: colors.ink }]}>Retake</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onCaptured(preview)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Post snap"
            style={[styles.primaryBtn, { backgroundColor: colors.brandSolid }]}
          >
            <Check size={16} color="#FFFFFF" />
            <Text style={[styles.btnText, { color: "#FFFFFF" }]}>Post Snap</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.viewport, { height: viewportHeight, backgroundColor: "#000", borderColor: colors.border }]}>
        {error ? (
          <View style={styles.centerOverlay}>
            <Camera size={28} color={colors.textTertiary} />
            <Text style={[styles.errorText, { color: "#F8FAFC" }]}>{error}</Text>
          </View>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: facingMode === "user" ? "scaleX(-1)" : undefined,
              }}
            />
            {initializing && (
              <View style={styles.centerOverlay}>
                <ActivityIndicator size="large" color="#FFFFFF" />
              </View>
            )}
          </>
        )}
      </View>

      <View style={styles.controlsRow}>
        <TouchableOpacity
          onPress={() => {
            stopStream();
            onCancel();
          }}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Cancel camera"
          style={[styles.iconBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
        >
          <X size={20} color={colors.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleTakePhoto}
          disabled={initializing || Boolean(error)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Capture photo"
          style={[
            styles.shutterOuter,
            { borderColor: colors.brand, opacity: initializing || error ? 0.4 : 1 },
          ]}
        >
          <View style={[styles.shutterInner, { backgroundColor: colors.brandSolid }]} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setFacingMode((prev) => (prev === "user" ? "environment" : "user"))}
          disabled={initializing || Boolean(error)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Switch camera"
          style={[
            styles.iconBtn,
            { backgroundColor: colors.surfaceSunken, borderColor: colors.border, opacity: initializing || error ? 0.4 : 1 },
          ]}
        >
          <RefreshCw size={18} color={colors.ink} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACE.x3,
  },
  viewport: {
    width: "100%",
    height: 320,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  centerOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACE.x4,
    gap: SPACE.x2,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  errorText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.x3,
    paddingTop: SPACE.x1,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterOuter: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: "100%",
    height: "100%",
    borderRadius: 26,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.x2,
    paddingVertical: SPACE.x3,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.x2,
    paddingVertical: SPACE.x3,
    borderRadius: RADIUS.lg,
  },
  btnText: {
    fontSize: 14,
    fontWeight: "600",
  },
});

/**
 * PhoneMockup — wraps a screenshot URL in an SVG phone frame.
 * Uses pure React Native + SVG-inspired View styling (no SVG library needed).
 */
import { Image, View } from "react-native";

interface PhoneMockupProps {
  src: string;         // URL to screenshot (must be accessible as static asset)
  width?: number;
  label?: string;
}

export default function PhoneMockup({ src, width = 220 }: PhoneMockupProps) {
  const height = width * 2.08;
  const borderRadius = width * 0.14;
  const bezelThickness = width * 0.055;
  const speakerWidth = width * 0.28;
  const cameraSize = width * 0.045;
  const buttonBarHeight = width * 0.065;

  return (
    <View
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: "#0A0F1E",
        borderWidth: bezelThickness,
        borderColor: "#1A2540",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 24 },
        shadowOpacity: 0.55,
        shadowRadius: 36,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Top notch bar */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: buttonBarHeight,
          backgroundColor: "#080D1A",
          zIndex: 10,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: cameraSize * 0.8,
          borderTopLeftRadius: borderRadius - bezelThickness,
          borderTopRightRadius: borderRadius - bezelThickness,
        }}
      >
        {/* Speaker pill */}
        <View
          style={{
            width: speakerWidth,
            height: cameraSize * 0.55,
            borderRadius: 999,
            backgroundColor: "#1E2D4A",
          }}
        />
        {/* Camera dot */}
        <View
          style={{
            width: cameraSize,
            height: cameraSize,
            borderRadius: cameraSize / 2,
            backgroundColor: "#1E2D4A",
          }}
        />
      </View>

      {/* Screenshot */}
      <Image
        source={{ uri: src }}
        style={{
          position: "absolute",
          top: buttonBarHeight,
          left: 0,
          right: 0,
          bottom: buttonBarHeight * 0.6,
        }}
        resizeMode="cover"
      />

      {/* Bottom home indicator */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: buttonBarHeight * 0.8,
          backgroundColor: "#080D1A",
          alignItems: "center",
          justifyContent: "center",
          borderBottomLeftRadius: borderRadius - bezelThickness,
          borderBottomRightRadius: borderRadius - bezelThickness,
          zIndex: 10,
        }}
      >
        <View
          style={{
            width: width * 0.3,
            height: cameraSize * 0.4,
            borderRadius: 999,
            backgroundColor: "#2B62E8",
            opacity: 0.6,
          }}
        />
      </View>

      {/* Side button highlights (decorative) */}
      <View
        style={{
          position: "absolute",
          right: -bezelThickness - 2,
          top: "30%",
          width: 3,
          height: width * 0.18,
          borderRadius: 2,
          backgroundColor: "#1A2540",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: -bezelThickness - 2,
          top: "25%",
          width: 3,
          height: width * 0.1,
          borderRadius: 2,
          backgroundColor: "#1A2540",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: -bezelThickness - 2,
          top: "38%",
          width: 3,
          height: width * 0.1,
          borderRadius: 2,
          backgroundColor: "#1A2540",
        }}
      />
    </View>
  );
}

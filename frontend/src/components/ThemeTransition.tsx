import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, StyleSheet } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "../contexts/ThemeContext";
import { runThemeMorph, THEME_MORPH_DURATION } from "../lib/themeMorph";
import { MOTION } from "../lib/tokens";

type WashState = { revision: number; color: string };

/**
 * Plays the light/dark switch.
 *
 * `ThemeProvider` owns the theme *state*; this owns the *feel* of changing it,
 * so no animation code runs inside the context every screen subscribes to.
 *
 * Each platform uses the tool it actually has:
 *   - Web: a scoped CSS transition eases every color in place (see
 *     global.css + src/lib/themeMorph.ts). Nothing is covered, so nothing can
 *     be missed by z-order, portaled dialogs included.
 *   - Native: there are no CSS transitions, so the previous page background is
 *     cross-dissolved out of a top-most modal window instead. The modal window
 *     is deliberate — a plain overlay would sit *under* screens presented as
 *     modals (Settings on iOS) and the switch would not animate there.
 *
 * Only explicit user changes animate: `themeRevision` is bumped by
 * `setColorScheme`, never by the startup restore of a saved preference, so a
 * cold launch does not flash. Both paths respect the OS reduce-motion setting
 * by switching instantly.
 */
export default function ThemeTransition() {
  const { colors, themeRevision } = useTheme();
  const reducedMotion = useReducedMotion();
  const [wash, setWash] = useState<WashState | null>(null);

  // The surface the user is looking at *before* this change.
  const previousSurfaceRef = useRef(colors.surfacePage);
  const revisionRef = useRef(themeRevision);

  /**
   * Layout timing, not effect timing: the DOM has to learn about the morph in
   * the same commit that repainted the new colors, otherwise the browser paints
   * the snap first and there is nothing left to transition.
   */
  useLayoutEffect(() => {
    const changed = themeRevision !== revisionRef.current;
    const previousSurface = previousSurfaceRef.current;

    revisionRef.current = themeRevision;
    previousSurfaceRef.current = colors.surfacePage;

    if (!changed || reducedMotion) return;

    if (Platform.OS === "web") {
      return runThemeMorph(THEME_MORPH_DURATION);
    }

    setWash({ revision: themeRevision, color: previousSurface });
  }, [themeRevision, colors.surfacePage, reducedMotion]);

  if (!wash) return null;

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      // Swallow Android's back key while the wash is on screen: dismissing it
      // early would pop the user back a route instead of ignoring the press.
      onRequestClose={() => setWash(null)}
    >
      <ThemeWash
        key={wash.revision}
        color={wash.color}
        duration={MOTION.slow}
        onFinished={() => setWash(null)}
      />
    </Modal>
  );
}

/**
 * The dissolving layer itself. Mounted once per toggle (the parent keys it on
 * the revision) so it always starts fully opaque and owns its own animation
 * lifecycle — a second toggle unmounts it mid-flight and starts a fresh one.
 */
function ThemeWash({
  color,
  duration,
  onFinished,
}: {
  color: string;
  duration: number;
  onFinished: () => void;
}) {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let mounted = true;
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration,
      easing: Easing.out(Easing.quad),
      // Opacity runs on the native thread, so a busy JS bridge can neither
      // delay the fade nor leave the layer stuck on screen.
      useNativeDriver: Platform.OS !== "web",
    });

    animation.start(({ finished }) => {
      if (mounted && finished) onFinished();
    });

    return () => {
      mounted = false;
      animation.stop();
    };
    // Mounted once per toggle, by key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]}
    />
  );
}

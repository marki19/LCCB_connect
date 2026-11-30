/**
 * ThreeBackground — web-only Three.js animated particle constellation.
 * Renders a canvas positioned absolutely behind whatever content sits above it.
 * Completely tree-shaken on native (Platform.OS check + dynamic import).
 */
"use client";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

interface ThreeBackgroundProps {
  style?: React.CSSProperties;
}

export default function ThreeBackground({ style }: ThreeBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let THREE: typeof import("three") | null = null;

    const init = async () => {
      THREE = await import("three");

      const W = canvas.clientWidth || window.innerWidth;
      const H = canvas.clientHeight || window.innerHeight;

      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(W, H);
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
      camera.position.z = 55;

      // ── Particle geometry ──────────────────────────────────────────────
      const COUNT = 120;
      const positions = new Float32Array(COUNT * 3);
      const velocities: { vx: number; vy: number; vz: number }[] = [];

      for (let i = 0; i < COUNT; i++) {
        positions[i * 3]     = (Math.random() - 0.5) * 100;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 60;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 40;
        velocities.push({
          vx: (Math.random() - 0.5) * 0.03,
          vy: (Math.random() - 0.5) * 0.02,
          vz: (Math.random() - 0.5) * 0.01,
        });
      }

      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", posAttr);

      // Cobalt bright dots
      const mat = new THREE.PointsMaterial({
        color: 0x2b62e8,
        size: 0.6,
        transparent: true,
        opacity: 0.75,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(geo, mat);
      scene.add(points);

      // Gold accent dots (smaller subset)
      const goldCount = 30;
      const goldPos = new Float32Array(goldCount * 3);
      for (let i = 0; i < goldCount; i++) {
        goldPos[i * 3]     = (Math.random() - 0.5) * 100;
        goldPos[i * 3 + 1] = (Math.random() - 0.5) * 60;
        goldPos[i * 3 + 2] = (Math.random() - 0.5) * 40;
      }
      const goldGeo = new THREE.BufferGeometry();
      goldGeo.setAttribute("position", new THREE.BufferAttribute(goldPos, 3));
      const goldMat = new THREE.PointsMaterial({
        color: 0xf2b21b,
        size: 0.35,
        transparent: true,
        opacity: 0.5,
        sizeAttenuation: true,
      });
      scene.add(new THREE.Points(goldGeo, goldMat));

      // ── Line connections ───────────────────────────────────────────────
      const lineGeo = new THREE.BufferGeometry();
      const linePositions = new Float32Array(COUNT * COUNT * 6); // over-allocate
      const lineAttr = new THREE.BufferAttribute(linePositions, 3);
      lineAttr.setUsage(THREE.DynamicDrawUsage);
      lineGeo.setAttribute("position", lineAttr);
      const lineMat = new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({
          color: 0x2b62e8,
          transparent: true,
          opacity: 0.12,
        })
      );
      scene.add(lineMat);

      // ── Mouse parallax ────────────────────────────────────────────────
      let mx = 0, my = 0;
      const onMouseMove = (e: MouseEvent) => {
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      window.addEventListener("mousemove", onMouseMove);

      // ── Resize ────────────────────────────────────────────────────────
      const onResize = () => {
        const nW = canvas.clientWidth || window.innerWidth;
        const nH = canvas.clientHeight || window.innerHeight;
        renderer.setSize(nW, nH);
        camera.aspect = nW / nH;
        camera.updateProjectionMatrix();
      };
      window.addEventListener("resize", onResize);

      // ── Animate ───────────────────────────────────────────────────────
      const CONNECT_DIST = 14;

      let isInView = true;
      let isTabVisible = typeof document === "undefined" || document.visibilityState !== "hidden";
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

      const animate = () => {
        if (!isInView || !isTabVisible) {
          rafRef.current = 0;
          return;
        }
        rafRef.current = requestAnimationFrame(animate);

        // Move particles
        for (let i = 0; i < COUNT; i++) {
          positions[i * 3]     += velocities[i].vx;
          positions[i * 3 + 1] += velocities[i].vy;
          positions[i * 3 + 2] += velocities[i].vz;

          // Wrap bounds
          if (Math.abs(positions[i * 3]) > 50) velocities[i].vx *= -1;
          if (Math.abs(positions[i * 3 + 1]) > 30) velocities[i].vy *= -1;
          if (Math.abs(positions[i * 3 + 2]) > 20) velocities[i].vz *= -1;
        }
        posAttr.needsUpdate = true;

        // Rebuild connection lines
        let lineIdx = 0;
        for (let i = 0; i < COUNT; i++) {
          for (let j = i + 1; j < COUNT; j++) {
            const dx = positions[i * 3] - positions[j * 3];
            const dy = positions[i * 3 + 1] - positions[j * 3 + 1];
            const dz = positions[i * 3 + 2] - positions[j * 3 + 2];
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist < CONNECT_DIST) {
              linePositions[lineIdx++] = positions[i * 3];
              linePositions[lineIdx++] = positions[i * 3 + 1];
              linePositions[lineIdx++] = positions[i * 3 + 2];
              linePositions[lineIdx++] = positions[j * 3];
              linePositions[lineIdx++] = positions[j * 3 + 1];
              linePositions[lineIdx++] = positions[j * 3 + 2];
            }
          }
        }
        lineAttr.needsUpdate = true;
        lineGeo.setDrawRange(0, lineIdx / 3);

        // Camera parallax
        camera.position.x += (mx * 4 - camera.position.x) * 0.03;
        camera.position.y += (-my * 2 - camera.position.y) * 0.03;
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
      };

      const ensureAnimating = () => {
        if (prefersReducedMotion) {
          renderer.render(scene, camera);
          return;
        }
        if (isInView && isTabVisible && !rafRef.current) {
          animate();
        }
      };

      const onVisibilityChange = () => {
        isTabVisible = document.visibilityState !== "hidden";
        if (!isTabVisible && rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        } else {
          ensureAnimating();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      const observer =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver(
              (entries) => {
                isInView = Boolean(entries[0]?.isIntersecting);
                if (!isInView && rafRef.current) {
                  cancelAnimationFrame(rafRef.current);
                  rafRef.current = 0;
                } else {
                  ensureAnimating();
                }
              },
              { threshold: 0.02 }
            )
          : null;
      if (observer) observer.observe(canvas);

      ensureAnimating();

      // Cleanup
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("resize", onResize);
        renderer.dispose();
      };
    };

    let cleanup: (() => void) | undefined;
    init().then((fn) => { cleanup = fn; });
    return () => { cleanup?.(); };
  }, []);

  if (Platform.OS !== "web") return null;

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
        ...style,
      }}
    />
  );
}

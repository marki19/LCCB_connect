import React, { useId } from "react";
import Svg, { Defs, G, Mask, Path, Rect, Use } from "react-native-svg";

export interface NavIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function HomeNavIcon({ size = 20, color = "currentColor" }: NavIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Path
        d="M48.4 18.1 Q50 17 51.6 18.1 L84.4 40.9 Q86 42 86 44 V81 Q86 83 84 83 H79 Q77 83 77 81 V47.7 Q77 46.5 76 45.8 L51.2 28.6 Q50 27.8 48.8 28.6 L24 45.8 Q23 46.5 23 47.7 V72.5 Q23 74 24.5 74 H43 Q44.5 74 44.5 72.5 V56.5 Q44.5 55 46 55 H52 Q53.5 55 53.5 56.5 V81 Q53.5 83 51.5 83 H16 Q14 83 14 81 V44 Q14 42 15.6 40.9 Z"
        fill={color}
      />
    </Svg>
  );
}

export function WebsitesNavIcon({ size = 20, color = "currentColor" }: NavIconProps) {
  const uid = useId().replace(/:/g, "");
  const maskId = `orbital-weave-mask-${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Defs>
        <Mask id={maskId}>
          <Rect width="100" height="100" fill="white" />
          <Path
            d="M29 50 C14 26 24 14 44 26 C57 34 65 42 71 50"
            stroke="black"
            strokeWidth={21}
            strokeLinecap="round"
          />
          <Path
            d="M29 50 C14 74 24 86 44 74 C57 66 65 58 71 50"
            stroke="black"
            strokeWidth={21}
            strokeLinecap="round"
          />
        </Mask>
      </Defs>
      <G mask={`url(#${maskId})`}>
        <Path
          d="M71 50 C86 26 76 14 56 26 C43 34 35 42 29 50"
          stroke={color}
          strokeWidth={11}
          strokeLinecap="round"
        />
        <Path
          d="M71 50 C86 74 76 86 56 74 C43 66 35 58 29 50"
          stroke={color}
          strokeWidth={11}
          strokeLinecap="round"
        />
      </G>
      <Path
        d="M29 50 C14 26 24 14 44 26 C57 34 65 42 71 50"
        stroke={color}
        strokeWidth={11}
        strokeLinecap="round"
      />
      <Path
        d="M29 50 C14 74 24 86 44 74 C57 66 65 58 71 50"
        stroke={color}
        strokeWidth={11}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function ThesisNavIcon({ size = 20, color = "currentColor" }: NavIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Path
        d="M25 79 L15 52.5 Q12.8 46.8 17.6 42.8 L43.2 21.5 Q48 17.5 50.4 23.2 L55 34"
        stroke={color}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M27 81 L24.4 50.5 Q23.8 44.5 29.5 42.6 L61.5 32.1 Q67.2 30.2 68.1 36.2 L70 48"
        stroke={color}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M42 48 H79 Q85.5 48 83.8 54.3 L77.7 76.2 Q76.1 82 70 82 H33 Q26.5 82 28.2 75.7 L34.3 53.8 Q35.9 48 42 48 Z"
        stroke={color}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ProjectsNavIcon({ size = 20, color = "currentColor" }: NavIconProps) {
  const uid = useId().replace(/:/g, "");
  const folderId = `folder-silhouette-${uid}`;
  const maskId = `folder-gap-mask-${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Defs>
        <Path
          id={folderId}
          d="M21 30 H37.5 C39.8 30 41.8 31.1 43.2 33 L46 36.8 C47 37.6 48.2 38 49.5 38 H67 C72 38 76 42 76 47 V73 C76 78 72 82 67 82 H21 C16 82 12 78 12 73 V39 C12 34 16 30 21 30 Z"
        />
        <Mask id={maskId}>
          <Rect width="100" height="100" fill="white" />
          <Use href={`#${folderId}`} fill="black" stroke="black" strokeWidth={9} strokeLinejoin="round" />
        </Mask>
      </Defs>
      <Use href={`#${folderId}`} transform="translate(10 -10)" fill={color} mask={`url(#${maskId})`} />
      <Use href={`#${folderId}`} fill={color} />
    </Svg>
  );
}

export function DiscussionsNavIcon({ size = 20, color = "currentColor" }: NavIconProps) {
  const uid = useId().replace(/:/g, "");
  const bubbleId = `front-bubble-${uid}`;
  const maskId = `chat-gap-mask-${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Defs>
        <Path
          id={bubbleId}
          d="M47 20 H76 C81.5 20 86 24.5 86 30 V71.2 C86 73.1 83.8 74.1 82.3 72.9 L71.2 63.4 C69.4 61.8 67.1 60 64.5 60 H47 C41.5 60 37 55.5 37 50 V30 C37 24.5 41.5 20 47 20 Z"
        />
        <Mask id={maskId}>
          <Rect width="100" height="100" fill="white" />
          <Use href={`#${bubbleId}`} fill="black" stroke="black" strokeWidth={10} strokeLinejoin="round" />
        </Mask>
      </Defs>
      <Path
        d="M24 36 H52 C57.5 36 62 40.5 62 46 V64 C62 69.5 57.5 74 52 74 H35.5 C32.9 74 30.6 75.8 28.8 77.4 L17.7 86.9 C16.2 88.1 14 87.1 14 85.2 V46 C14 40.5 18.5 36 24 36 Z"
        fill={color}
        mask={`url(#${maskId})`}
      />
      <Use href={`#${bubbleId}`} fill={color} />
    </Svg>
  );
}

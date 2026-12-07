import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Ported 1:1 from app_reference/src/components/Icon.jsx — same shape data,
// SVG primitives swapped for react-native-svg's.
type Shape =
  | { t: 'path'; d: string; fill?: true; fillRule?: 'evenodd' }
  | { t: 'circle'; cx: number; cy: number; r: number }
  | { t: 'rect'; x: number; y: number; width: number; height: number; rx: number };

const ICONS: Record<string, Shape[]> = {
  back: [{ t: 'path', d: 'M15 5l-7 7 7 7' }],
  close: [{ t: 'path', d: 'M6 6l12 12M18 6 6 18' }],
  plus: [{ t: 'path', d: 'M12 5v14M5 12h14' }],
  dotsH: [
    { t: 'circle', cx: 5, cy: 12, r: 1.4 },
    { t: 'circle', cx: 12, cy: 12, r: 1.4 },
    { t: 'circle', cx: 19, cy: 12, r: 1.4 },
  ],
  dotsV: [
    { t: 'circle', cx: 12, cy: 5, r: 1.4 },
    { t: 'circle', cx: 12, cy: 12, r: 1.4 },
    { t: 'circle', cx: 12, cy: 19, r: 1.4 },
  ],
  search: [
    { t: 'circle', cx: 11, cy: 11, r: 7 },
    { t: 'path', d: 'm20 20-3.6-3.6' },
  ],
  heart: [{ t: 'path', d: 'M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z' }],
  comment: [{ t: 'path', d: 'M21 12a8 8 0 0 1-11.7 7.1L3.2 21l1.9-6.2A8 8 0 1 1 21 12z' }],
  bookmark: [{ t: 'path', d: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z' }],
  send: [{ t: 'path', d: 'M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8z' }],
  edit: [{ t: 'path', d: 'M17 3.5 20.5 7 9 18.5H5.5V15z' }],
  camera: [
    { t: 'rect', x: 3, y: 5, width: 18, height: 14, rx: 3 },
    { t: 'path', d: 'm3 16 5-5 4 4 3-3 6 6' },
    { t: 'circle', cx: 9, cy: 9.5, r: 1.4 },
  ],
  addPhoto: [
    { t: 'rect', x: 3, y: 5, width: 18, height: 15, rx: 3 },
    { t: 'circle', cx: 12, cy: 12.5, r: 3.4 },
  ],
  location: [
    { t: 'path', d: 'M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z' },
    { t: 'circle', cx: 12, cy: 10, r: 2.4 },
  ],
  lock: [
    { t: 'path', d: 'M5 11V8a7 7 0 0 1 14 0v3' },
    { t: 'rect', x: 4, y: 11, width: 16, height: 10, rx: 3 },
  ],
  clock: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M12 7v5l3.2 2' },
  ],
  globe: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18' },
  ],
  mail: [{ t: 'path', d: 'M4 6h16v12H4zM4 7l8 6 8-6' }],
  bell: [
    { t: 'path', d: 'M4 9a8 8 0 0 1 16 0v5l2 3H2l2-3z' },
    { t: 'path', d: 'M10 21h4' },
  ],
  bellSlash: [{ t: 'path', d: 'M4 9a8 8 0 0 1 16 0v5l2 3H2l2-3zM3 3l18 18' }],
  attach: [{ t: 'path', d: 'M20.5 11.5 12 20a5 5 0 0 1-7-7l8-8a3.4 3.4 0 0 1 4.8 4.8l-8 8a1.8 1.8 0 0 1-2.5-2.5l7.4-7.4' }],
  mic: [{ t: 'path', d: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3' }],
  emoji: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M8.6 14.2a4.4 4.4 0 0 0 6.8 0M9.4 9.6h.01M14.6 9.6h.01' },
  ],
  check: [{ t: 'path', d: 'M20 6 9 17l-5-5' }],
  checkDouble: [
    { t: 'path', d: 'M1 6l3.4 3.4L11 3' },
    { t: 'path', d: 'M8 8.6 9.6 10 18 1.6' },
  ],
  eye: [
    { t: 'path', d: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z' },
    { t: 'circle', cx: 12, cy: 12, r: 2.6 },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // the show/hide-password toggle (TextField.tsx).
  eyeOff: [
    { t: 'path', d: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z' },
    { t: 'circle', cx: 12, cy: 12, r: 2.6 },
    { t: 'path', d: 'M3 3l18 18' },
  ],
  apple: [{ t: 'path', fill: true, d: 'M16.4 12.8c0-2.6 2.1-3.8 2.2-3.9-1.2-1.7-3-2-3.7-2-1.6-.2-3 .9-3.8.9s-2-.9-3.3-.9c-1.7 0-3.3 1-4.1 2.5-1.8 3-.5 7.6 1.3 10.1.9 1.2 1.9 2.6 3.2 2.5 1.3 0 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.2 3.1-2.5.6-.9 1.1-2 1.1-2.1s-2.6-1-2.6-3.6z' }],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // the post overflow menu's Delete action (PostOptionsMenu.tsx).
  trash: [
    { t: 'path', d: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' },
    { t: 'path', d: 'M10 11v6M14 11v6' },
  ],
  google: [{ t: 'path', d: 'M21 12.2H12v3.4h5.2A5.2 5.2 0 1 1 12 6.8c1.3 0 2.5.5 3.4 1.3' }],
  chevronRight: [{ t: 'path', d: 'm9 6 6 6-6 6' }],
  chevronLeft: [{ t: 'path', d: 'm15 6-6 6 6 6' }],
  chevronDown: [{ t: 'path', d: 'm6 9 6 6 6-6' }],
  // Not part of app_reference/src/components/Icon.jsx's set — the mock's
  // voice messages were decorative, with no real playback to control.
  // Added for Phase 6's actual voice-note player (MessageBubble.tsx).
  play: [{ t: 'path', fill: true, d: 'M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z' }],
  pause: [
    { t: 'rect', x: 6, y: 4, width: 4, height: 16, rx: 1 },
    { t: 'rect', x: 14, y: 4, width: 4, height: 16, rx: 1 },
  ],
  // The feed's mute button (PostMediaCarousel): a speaker with sound
  // waves, and the same speaker crossed out.
  volume: [{ t: 'path', d: 'M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13' }],
  volumeOff: [{ t: 'path', d: 'M11 5 6 9H3v6h3l5 4V5zM16 9l6 6M22 9l-6 6' }],
  homeTab: [{ t: 'path', d: 'M3 10.6 12 3.2l9 7.4V20a1 1 0 0 1-1 1h-4.6v-6H8.6v6H4a1 1 0 0 1-1-1z' }],
  exploreTab: [{ t: 'path', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m4 5-2.2 6.2L7.6 16l2.2-6.2z' }],
  postTab: [{ t: 'path', d: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M12 8.4v7.2M8.4 12h7.2' }],
  chatsTab: [{ t: 'path', d: 'M21 12a8 8 0 0 1-11.7 7.1L3.2 21l1.9-6.2A8 8 0 1 1 21 12z' }],
  youTab: [{ t: 'path', d: 'M12 4.6a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2M4.9 20a7.1 7.1 0 0 1 14.2 0' }],
  // Solid counterparts of the four tabs above, for TabBar's active state —
  // an outline-vs-filled distinction (Instagram/Twitter's convention)
  // instead of color alone. homeTab/chatsTab/youTab's own outline paths
  // already close into a single well-formed silhouette, so they're reused
  // as-is with `fill: true`. exploreTab's needle used to be dropped
  // entirely for a plain solid disc — filling it in the same flat color
  // as the disc made it invisible, so the active Explore tab just read as
  // a blank black circle instead of a compass (found on a real device,
  // not by re-reading the SVG). Reusing the exact same circle+needle `d`
  // string with `fillRule: 'evenodd'` instead punches the needle out as a
  // true transparent cutout — parity-based, so it doesn't need to know or
  // match whatever's behind the icon (the tab bar's frosted glass isn't
  // one flat color to match anyway).
  homeTabFilled: [{ t: 'path', fill: true, d: 'M3 10.6 12 3.2l9 7.4V20a1 1 0 0 1-1 1h-4.6v-6H8.6v6H4a1 1 0 0 1-1-1z' }],
  exploreTabFilled: [{ t: 'path', fill: true, fillRule: 'evenodd', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m4 5-2.2 6.2L7.6 16l2.2-6.2z' }],
  chatsTabFilled: [{ t: 'path', fill: true, d: 'M21 12a8 8 0 0 1-11.7 7.1L3.2 21l1.9-6.2A8 8 0 1 1 21 12z' }],
  youTabFilled: [{ t: 'path', fill: true, d: 'M12 4.6a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2M4.9 20a7.1 7.1 0 0 1 14.2 0' }],
  alertCircle: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M12 8v5M12 16.2v.1' },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // Phase 8's mod-only pin-a-post action (post/[postId].tsx).
  pin: [{ t: 'path', d: 'M14 4 20 10 15.5 12.5 13 18l-2-2-4 4-1.5-1.5 4-4-2-2 5.5-2.5z' }],
  settings: [
    { t: 'circle', cx: 12, cy: 12, r: 3.2 },
    {
      t: 'path',
      d: 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-3-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9h-.2a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-3l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5v-.2a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 3 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 3h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z',
    },
  ],
  // Added for the "You" tab's Settings and activity screen (a full page
  // now, not the old drawer — see that screen's own comment) and the
  // hamburger trigger that opens it.
  menu: [{ t: 'path', d: 'M4 7h16M4 12h16M4 17h16' }],
  moon: [{ t: 'path', d: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z' }],
  history: [
    { t: 'path', d: 'M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z' },
    { t: 'path', d: 'M2.5 8 5 3.5h14L21.5 8' },
    { t: 'path', d: 'M9.5 12.5h5' },
  ],
  chartLine: [
    { t: 'rect', x: 4, y: 13, width: 4, height: 7, rx: 1 },
    { t: 'rect', x: 10, y: 8, width: 4, height: 12, rx: 1 },
    { t: 'rect', x: 16, y: 4, width: 4, height: 16, rx: 1 },
  ],
  star: [{ t: 'path', d: 'M12 3.3l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z' }],
  tag: [
    { t: 'path', d: 'M11.5 3H4v7.5L14 20.5l7-7z' },
    { t: 'circle', cx: 7.6, cy: 7.6, r: 1.5 },
  ],
  noEntry: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M6 6l12 12' },
  ],
  textLines: [{ t: 'path', d: 'M4 6h16M4 12h11M4 18h7' }],
  device: [
    { t: 'rect', x: 7, y: 2.5, width: 10, height: 19, rx: 2 },
    { t: 'path', d: 'M10.5 18.5h3' },
  ],
  download: [
    { t: 'path', d: 'M12 3v12m0 0-4-4m4 4 4-4' },
    { t: 'path', d: 'M5 19h14' },
  ],
  receipt: [
    { t: 'rect', x: 5.5, y: 3, width: 13, height: 18, rx: 2 },
    { t: 'path', d: 'M9 8h6M9 12h6M9 16h3.5' },
  ],
  help: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.9.5-1.1.9-1.1 1.8' },
    { t: 'circle', cx: 12, cy: 17, r: 0.9 },
  ],
  shield: [{ t: 'path', d: 'M12 3.2 19 6v5.5c0 4.8-3 7.9-7 9.3-4-1.4-7-4.5-7-9.3V6z' }],
  info: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M12 11v6' },
    { t: 'circle', cx: 12, cy: 7.7, r: 0.9 },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // the create-post modal's Event tab (event "Starts" field, EventCard).
  calendar: [
    { t: 'rect', x: 4, y: 5, width: 16, height: 15, rx: 2 },
    { t: 'path', d: 'M4 10h16M8 3v4M16 3v4' },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // New Story's "Record video" button (create-story.tsx). A video camera.
  video: [
    { t: 'rect', x: 2, y: 6, width: 14, height: 12, rx: 2 },
    { t: 'path', d: 'm16 10 6-4v12l-6-4z' },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // the in-app camera picker's front/back flip button (MediaGridPicker.tsx).
  flipCamera: [
    { t: 'path', d: 'M17 2l3 3-3 3M20 5H8a5 5 0 0 0-5 5' },
    { t: 'path', d: 'M7 22l-3-3 3-3M4 19h12a5 5 0 0 0 5-5' },
  ],
  // Not part of app_reference/src/components/Icon.jsx's set — added for
  // the in-app camera picker's expand-to-full-screen toggle
  // (MediaGridPicker.tsx). Four corner brackets, the standard
  // "maximize"/"minimize" pictogram — paired with `minimize` below.
  maximize: [
    { t: 'path', d: 'M8 3H5a2 2 0 0 0-2 2v3' },
    { t: 'path', d: 'M21 8V5a2 2 0 0 0-2-2h-3' },
    { t: 'path', d: 'M16 21h3a2 2 0 0 0 2-2v-3' },
    { t: 'path', d: 'M3 16v3a2 2 0 0 0 2 2h3' },
  ],
  minimize: [
    { t: 'path', d: 'M8 3v3a2 2 0 0 1-2 2H3' },
    { t: 'path', d: 'M21 8h-3a2 2 0 0 1-2-2V3' },
    { t: 'path', d: 'M16 21v-3a2 2 0 0 1 2-2h3' },
    { t: 'path', d: 'M3 16h3a2 2 0 0 1 2 2v3' },
  ],
  // Photo editor (components/create/PhotoEditor.tsx) — not in the mock.
  crop: [
    { t: 'path', d: 'M6 2v14a2 2 0 0 0 2 2h14' },
    { t: 'path', d: 'M18 22V8a2 2 0 0 0-2-2H2' },
  ],
  rotateCw: [
    { t: 'path', d: 'M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8' },
    { t: 'path', d: 'M21 3v5h-5' },
  ],
  flipHorizontal: [
    { t: 'path', d: 'M9 7 4 12l5 5z' },
    { t: 'path', d: 'm15 7 5 5-5 5z' },
    { t: 'path', d: 'M12 3v2M12 9v2M12 15v2M12 21v-2' },
  ],
  undo: [
    { t: 'path', d: 'M3 12a9 9 0 1 0 9-9 9.8 9.8 0 0 0-6.7 2.7L3 8' },
    { t: 'path', d: 'M3 3v5h5' },
  ],
};

type IconProps = {
  name: keyof typeof ICONS;
  size?: number;
  color: string;
  filled?: boolean;
  strokeWidth?: number;
};

export default function Icon({ name, size = 20, color, filled = false, strokeWidth = 2.75 }: IconProps) {
  const shapes = ICONS[name];
  if (!shapes) return null;
  const fillOnly = shapes.some((s) => s.t === 'path' && s.fill);
  const fill = filled || fillOnly ? color : 'none';
  const stroke = fillOnly ? 'none' : color;
  const sw = fillOnly ? 0 : strokeWidth;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {shapes.map((s, i) => {
        if (s.t === 'path') return <Path key={i} d={s.d} fillRule={s.fillRule} />;
        if (s.t === 'circle') return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} />;
        if (s.t === 'rect') return <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} />;
        return null;
      })}
    </Svg>
  );
}

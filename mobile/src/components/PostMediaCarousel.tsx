import { Image, type ImageLoadEventData } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ViewToken } from 'react-native';

import Icon from '@/components/Icon';
import { Fonts, Radius, Spacing, type ThemeColors } from '@/constants/theme';
import { useCappedMediaHeight } from '@/hooks/use-capped-media-height';
import { useTheme } from '@/hooks/use-theme';
import { toggleFeedMuted, useFeedMuted } from '@/lib/feed-sound';
import { cachedImageSource, clipShape, feedShapeAspectRatio, framedVideoLayout, VIDEO_BUFFER_OPTIONS, type FeedShape, type MediaFraming } from '@/lib/mediaUtils';
import type { PostMediaItem } from '@/lib/posts';

/** A stored file (an http(s) URL from the `media` function), as opposed to a local file the composer is previewing. */
const isRemote = (uri: string) => /^https?:\/\//i.test(uri);

/**
 * Tells the native player whether to play sound. A VideoPlayer is a handle
 * to a native object that's changed by assigning its properties, like a
 * DOM node, not React state. The React Compiler can't tell the two apart
 * and refuses the assignment inside a component ("`player` cannot be
 * modified", react-hooks/immutability), which would leave this whole
 * component uncompiled. So it's done here, outside one, and called from an
 * effect.
 */
function setPlayerMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

/** Never depends on props/state, so a module-level constant is stable across every render without a ref. */
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 50 };

/**
 * The feed card's media height cap, as a fraction of the window's height.
 * Lives here rather than in PostCard.tsx because the Post composer's
 * review screen needs the exact same cap to preview a post at the size
 * the feed will actually draw it.
 *
 * Raised from 0.55 when portrait posts went from 4:5 to 3:4 (see
 * FEED_SHAPES in lib/mediaUtils.ts): a full-width 3:4 photo on a ~20:9
 * phone like the Galaxy A14 is roughly 54–58% of the window's height
 * (depending on whether that height includes the nav bar), so the old cap
 * could show the taller shape with bars on its sides.
 */
export const FEED_MEDIA_MAX_HEIGHT_FRACTION = 0.6;

/**
 * A carousel slide. `cropAspectRatio` is only set by the Post composer's
 * review screen, for a local photo that hasn't been uploaded yet: the
 * upload will crop it to the post's shape (lib/mediaUtils.ts's
 * `FEED_SHAPES`), so the preview draws that crop now instead of the
 * uncropped original — centered for an unedited photo, and the whole
 * rendered file for one the photo editor already cropped to that shape.
 * Posted media never sets it — its stored file is already cropped, so its
 * natural size *is* the crop.
 */
export type CarouselMediaItem = PostMediaItem & { cropAspectRatio?: number };

/**
 * A post's media, as an IG-style horizontal carousel — used by both
 * PostCard (the feed) and the post detail screen, replacing what used to
 * be a single `imageUrls[0]` render. Ported to a real carousel now that
 * `create-post.tsx` can actually attach more than one item; PostCard's
 * "1/N" badge existed for this since before there was anything behind
 * it.
 *
 * Sizing follows `useCappedMediaHeight`'s own documented rule: a photo is
 * letterboxed, never cropped further, to fit a height cap. The box's
 * aspect ratio is fixed from the *first* slide only (matching Instagram's
 * own carousel behavior — later slides don't resize the box); every
 * slide renders `contentFit="contain"` inside that fixed box, so a
 * differently-shaped later slide letterboxes instead of getting cropped
 * to force uniformity with the first.
 *
 * A slide with `cropAspectRatio` follows the same rules, just with its
 * shape known up front instead of read from the loaded file: the box
 * takes the first slide's crop ratio, and each slide is drawn as its own
 * crop (a `cover` image in a box of that ratio) letterboxed inside it.
 *
 * The box is always the card's full width, with its height worked out
 * here: width ÷ the shape, capped. It used to be `width: '100%'` with
 * `aspectRatio` and `maxHeight` left to the layout engine, which, once the
 * cap bit, kept the ratio and gave up the width: a tall video in a post (a
 * screen recording, about 1 : 2.2, or any 9:16 phone video) drew as a
 * narrow column at the card's left edge (found 2026-12-02 on the A14).
 * Measured instead, the box keeps the full width and the media letterboxes
 * inside it, which is what the rule above always said.
 */
export default function PostMediaCarousel({
  media,
  maxHeightFraction,
  onPress,
  onActiveIndexChange,
  videoControls = true,
  clipFill = false,
  onVideoNaturalSize,
  autoplay,
  initialIndex,
}: {
  media: CarouselMediaItem[];
  maxHeightFraction: number;
  onPress?: () => void;
  /**
   * The slide to open on, read once at mount. The composer's review screen
   * opens on a photo or video just taken (create-post.tsx); everywhere
   * else starts at the first slide.
   */
  initialIndex?: number;
  /**
   * In the feed: whether this post is the one on screen, with the screen
   * and the app in front (app/c/[communityId]/index.tsx works it out). The
   * visible slide's video then plays by itself, looping, with the feed's
   * shared sound setting (lib/feed-sound.ts), and a mute button sits at the
   * bottom right. Left undefined outside the feed (a post's own screen, the
   * composer): videos wait for a tap as before, and there's no mute button.
   */
  autoplay?: boolean;
  /**
   * The post is a clip: fill the box with the video, cropped to its framing
   * (or centre-cropped to its closest shape), instead of letterboxing it.
   * Letterboxing a portrait phone video under the feed's height cap is what
   * made clips look small with side borders — see
   * 20260917100000_clip_framing.sql.
   */
  clipFill?: boolean;
  /**
   * The first slide's video track size once it loads. Raw — expo-video
   * ignores the rotation flag — so it's only a fallback for a clip with no
   * rotation-corrected size of its own (an in-app camera recording; see
   * create-post.tsx).
   */
  onVideoNaturalSize?: (width: number, height: number) => void;
  /**
   * Native playback controls on video slides. The feed turns them off for a
   * clip: native controls swallow taps, and a tap on a clip should open the
   * full-screen clips viewer (onPress) instead of playing it inline.
   */
  videoControls?: boolean;
  /** Fires with the visible slide's index, so a parent can act on "the current slide" (the composer's remove button). */
  onActiveIndexChange?: (index: number) => void;
}) {
  const colors = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const maxHeight = useCappedMediaHeight(maxHeightFraction);

  const [aspectRatio, setAspectRatio] = useState(1);
  const [cardWidth, setCardWidth] = useState(0);
  const startIndex = Math.min(Math.max(initialIndex ?? 0, 0), Math.max(media.length - 1, 0));
  const [activeIndex, setActiveIndex] = useState(startIndex);
  // FlatList can only start on a later slide if it mounts knowing the slide
  // width (initialScrollIndex + getItemLayout), so then it waits for the
  // first layout. Starting on the first slide mounts at once, as always.
  const [opensLater] = useState(startIndex > 0);
  const waitForWidth = opensLater && cardWidth === 0;

  // A feed clip paused by a tap in its middle (Thenuja, 2026-12-02). It
  // stays paused only while it's the post on screen: once it scrolls away
  // (autoplay goes false) the pause is forgotten, so coming back plays it
  // again. Reset while rendering, React's pattern for state that follows a
  // prop, rather than in an effect.
  const [pausedByTap, setPausedByTap] = useState(false);
  const [lastAutoplay, setLastAutoplay] = useState(autoplay);
  if (autoplay !== lastAutoplay) {
    setLastAutoplay(autoplay);
    if (!autoplay) setPausedByTap(false);
  }

  const handleLayout = (event: LayoutChangeEvent) => {
    setCardWidth(event.nativeEvent.layout.width);
  };

  // A known crop ratio wins over the natural-size state below, and is read
  // fresh every render, so removing the first slide in the composer
  // reshapes the box to the new first slide immediately. A video's stored,
  // rotation-corrected aspect wins over its raw track size for the same
  // reason (see onVideoNaturalSize).
  const fillsClip = clipFill && media[0]?.kind === 'video';
  const clipBoxShape = fillsClip ? clipShape(media[0].framing, media[0].videoAspect) : null;
  const firstVideoAspect = media[0]?.kind === 'video' && media[0].videoAspect && media[0].videoAspect > 0 ? media[0].videoAspect : null;
  const boxAspectRatio = clipBoxShape ? feedShapeAspectRatio(clipBoxShape) : (media[0]?.cropAspectRatio ?? firstVideoAspect ?? aspectRatio);
  // Full width, height from the shape, capped (see the comment above).
  const boxHeight = cardWidth > 0 ? Math.min(cardWidth / boxAspectRatio, maxHeight) : 0;
  // Removing the last slide can leave activeIndex one past the end until
  // FlatList reports the new visible slide.
  const shownIndex = Math.min(activeIndex, Math.max(media.length - 1, 0));

  useEffect(() => {
    onActiveIndexChange?.(shownIndex);
  }, [shownIndex, onActiveIndexChange]);

  // Only the first slide's natural dimensions ever set the box's shape —
  // later slides letterbox inside whatever that first one established.
  const handleFirstImageLoad = (event: ImageLoadEventData) => {
    if (media[0]?.kind === 'image') setAspectRatio(event.source.width / event.source.height);
  };
  const handleFirstVideoSize = (width: number, height: number) => {
    if (media[0]?.kind === 'video') {
      setAspectRatio(width / height);
      onVideoNaturalSize?.(width, height);
    }
  };

  // setActiveIndex's own identity is stable across renders (a guarantee
  // React makes for every setState function), so this stays a single
  // stable reference across renders without needing a ref at all.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0]?.index;
    if (first != null) setActiveIndex(first);
  }, []);

  // Memoized by the React Compiler on what it actually reads. It used to be a
  // useCallback with an eslint-disable'd dependency list, and that
  // suppression made the compiler skip this whole component.
  const renderItem = ({ item, index }: { item: CarouselMediaItem; index: number }) => {
    if (cardWidth === 0) return null;
    const slideStyle = { width: cardWidth, height: '100%' as const };
    if (item.kind === 'video') {
      return (
        <CarouselVideoSlide
          uri={item.url}
          active={index === activeIndex}
          inFeed={autoplay !== undefined}
          playing={autoplay === true && index === activeIndex && !pausedByTap}
          style={slideStyle}
          controls={videoControls}
          onNaturalSize={index === 0 ? handleFirstVideoSize : undefined}
          fill={
            clipBoxShape
              ? { shape: clipBoxShape, framing: item.framing ?? null, videoAspect: item.videoAspect ?? null, boxWidth: cardWidth, boxHeight }
              : undefined
          }
        />
      );
    }
    if (item.cropAspectRatio && boxHeight > 0) {
      // `contain` for the crop box, `cover` for the photo inside it —
      // together they draw exactly the centered crop the upload will
      // make, letterboxed the way the posted file will be.
      const crop = item.cropAspectRatio;
      const cropBox =
        crop >= cardWidth / boxHeight ? { width: cardWidth, height: cardWidth / crop } : { width: boxHeight * crop, height: boxHeight };
      return (
        <View style={[slideStyle, styles.cropSlide]}>
          <Image source={cachedImageSource(item.url)} style={cropBox} contentFit="cover" />
        </View>
      );
    }
    return (
      <Image
        source={cachedImageSource(item.url)}
        style={slideStyle}
        contentFit="contain"
        transition={150}
        cachePolicy="memory-disk"
        onLoad={index === 0 ? handleFirstImageLoad : undefined}
      />
    );
  };

  if (media.length === 0) return null;

  const content = (
    // Before the first layout there's no width to work from, so the ratio
    // alone gives the box a height (no cap: with a cap the engine would
    // narrow it, and this first layout is what measures the full width).
    <View style={[styles.wrap, cardWidth > 0 ? { height: boxHeight } : { aspectRatio: boxAspectRatio }]} onLayout={handleLayout}>
      {!waitForWidth && (
        <FlatList
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          removeClippedSubviews
          windowSize={3}
          data={media}
          keyExtractor={(item) => item.url}
          renderItem={renderItem}
          viewabilityConfig={VIEWABILITY_CONFIG}
          onViewableItemsChanged={onViewableItemsChanged}
          scrollEnabled={media.length > 1}
          initialScrollIndex={opensLater ? startIndex : undefined}
          getItemLayout={opensLater ? (_, index) => ({ length: cardWidth, offset: cardWidth * index, index }) : undefined}
        />
      )}
      {media.length > 1 && (
        <Text style={styles.indexBadge}>
          {shownIndex + 1}/{media.length}
        </Text>
      )}
      {autoplay !== undefined && !videoControls && media[shownIndex]?.kind === 'video' && cardWidth > 0 && (
        <FeedPauseZone
          boxWidth={cardWidth}
          boxHeight={boxHeight}
          paused={pausedByTap}
          onToggle={() => setPausedByTap((paused) => !paused)}
        />
      )}
      {autoplay !== undefined && media[shownIndex]?.kind === 'video' && (
        <FeedMuteButton raised={videoControls} />
      )}
    </View>
  );

  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}

/**
 * The feed's mute button, bottom right on a video slide. It flips the one
 * shared setting (lib/feed-sound.ts), so every feed video follows. Its own
 * Pressable takes the tap, so pressing it doesn't also open the clips
 * viewer (the card's onPress). Raised above the native control bar on a
 * video that has one (a video in a regular post), whose own buttons sit
 * along the bottom.
 */
function FeedMuteButton({ raised }: { raised: boolean }) {
  const muted = useFeedMuted();
  return (
    <Pressable
      onPress={toggleFeedMuted}
      hitSlop={10}
      style={[muteStyles.button, raised && muteStyles.raised]}
      accessibilityRole="button"
      accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'}
    >
      <Icon name={muted ? 'volumeOff' : 'volume'} size={18} color="#ffffff" strokeWidth={2.2} />
    </Pressable>
  );
}

/**
 * The middle of a feed clip (Thenuja, 2026-12-02): a tap here pauses or
 * resumes it in the feed. A tap anywhere else on the clip still opens the
 * clips viewer, the card's onPress: this zone's own Pressable takes its
 * taps first. Invisible while the clip plays; ▶ while it's paused. A square
 * a third of the clip's width, centred. Only on a clip: a video in a
 * regular post has native controls for this.
 */
function FeedPauseZone({ boxWidth, boxHeight, paused, onToggle }: { boxWidth: number; boxHeight: number; paused: boolean; onToggle: () => void }) {
  const size = Math.min(boxWidth, boxHeight) / 3;
  return (
    <Pressable
      onPress={onToggle}
      style={[muteStyles.pauseZone, { width: size, height: size, left: (boxWidth - size) / 2, top: (boxHeight - size) / 2 }]}
      accessibilityRole="button"
      accessibilityLabel={paused ? 'Play' : 'Pause'}
    >
      {paused && (
        <View style={muteStyles.pausedBadge}>
          <Icon name="play" size={24} color="#ffffff" />
        </View>
      )}
    </Pressable>
  );
}

const muteStyles = StyleSheet.create({
  pauseZone: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausedBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    // On any video, light or dark; not a theme colour on purpose.
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  button: {
    position: 'absolute',
    right: Spacing[3],
    bottom: Spacing[3],
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    // On any video, light or dark; not a theme colour on purpose.
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  raised: {
    bottom: 64,
  },
});

/**
 * A video slide.
 *
 * In the feed (`inFeed`), since the APK Beta Phase's clip item: the slide
 * of the post on screen plays by itself (`playing`), looping, muted or not
 * as the feed's shared setting says, and pauses the moment it isn't. Muted
 * playback leaves other apps' audio alone (`audioMixingMode: 'auto'`).
 *
 * Elsewhere (a post's own screen, the composer): paused until its slide is
 * the active one, with native controls so a tap can play, seek and mute
 * it, as before.
 *
 * A stored video (an http(s) URL) is cached on the phone (`useCaching`):
 * its URL is the same all day (presignStableRead()), so every loop,
 * scroll back, the clips viewer and the stories find it there instead of
 * downloading it again (lib/video-cache.ts).
 */
function CarouselVideoSlide({
  uri,
  active,
  inFeed,
  playing,
  style,
  controls,
  onNaturalSize,
  fill,
}: {
  uri: string;
  active: boolean;
  /** Rendered in the feed, where videos autoplay; see the carousel's `autoplay`. */
  inFeed: boolean;
  /** In the feed: this is the visible slide of the post on screen. */
  playing: boolean;
  style: { width: number; height: number | '100%' };
  controls: boolean;
  onNaturalSize?: (width: number, height: number) => void;
  /** A clip filling its box — see the carousel's `clipFill`. */
  fill?: { shape: FeedShape; framing: MediaFraming | null; videoAspect: number | null; boxWidth: number; boxHeight: number };
}) {
  const player = useVideoPlayer({ uri, useCaching: isRemote(uri) }, (p) => {
    p.loop = inFeed;
    p.bufferOptions = VIDEO_BUFFER_OPTIONS;
    if (inFeed) {
      p.muted = true;
      p.audioMixingMode = 'auto';
    }
  });
  const feedMuted = useFeedMuted();

  useEffect(() => {
    if (!onNaturalSize) return;
    // A slide can become the first one after its video already loaded
    // (the composer removing the slide before it), and sourceLoad won't
    // fire a second time — so read an already-known size first.
    const knownSize = player.availableVideoTracks[0]?.size;
    if (knownSize && knownSize.width > 0 && knownSize.height > 0) onNaturalSize(knownSize.width, knownSize.height);
    const subscription = player.addListener('sourceLoad', ({ availableVideoTracks }) => {
      const size = availableVideoTracks[0]?.size;
      if (size && size.width > 0 && size.height > 0) onNaturalSize(size.width, size.height);
    });
    return () => subscription.remove();
  }, [player, onNaturalSize]);

  useEffect(() => {
    if (playing) player.play();
    else if (inFeed || !active) player.pause();
  }, [playing, inFeed, active, player]);

  useEffect(() => {
    if (inFeed) setPlayerMuted(player, feedMuted);
  }, [inFeed, feedMuted, player]);

  if (fill) {
    // With a known displayed aspect, draw the video at its framed size and
    // offset (larger than the box) and let the box clip it. Without one (a
    // clip posted before framing existed), `cover` still fills the box with
    // a centre crop — no side bars either way. `cover` rather than `fill` on
    // the sized view too, so a slightly-off stored aspect can't stretch it.
    // textureView: Android's default SurfaceView doesn't honour its parent's
    // clipping, so an oversized video would spill out of the card.
    //
    // pointerEvents none without controls: Android's VideoView takes any
    // touch that lands on it and re-sends it to JS in its own coordinates
    // instead of the screen's, so the first few pixels a finger moves during
    // a tap look like leaving the card and the carousel's onPress (open the
    // clips viewer) is cancelled. Found on the A14; a synthetic no-movement
    // tap still worked, which hid it. Keeping touches off the video sends
    // them to the Pressable the normal way.
    const layout =
      fill.videoAspect && fill.boxHeight > 0 ? framedVideoLayout(fill.boxWidth, fill.boxHeight, fill.videoAspect, fill.shape, fill.framing) : null;
    return (
      <View style={[style, slideStyles.clipSlide]} pointerEvents={controls ? 'auto' : 'none'}>
        <VideoView
          player={player}
          style={layout ? { position: 'absolute', width: layout.width, height: layout.height, left: layout.left, top: layout.top } : StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={controls}
          surfaceType="textureView"
        />
      </View>
    );
  }

  return <VideoView player={player} style={style} contentFit="contain" nativeControls={controls} />;
}

const slideStyles = StyleSheet.create({
  clipSlide: {
    overflow: 'hidden',
  },
});

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      width: '100%',
      borderRadius: Radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    cropSlide: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    indexBadge: {
      position: 'absolute',
      right: 10,
      top: 10,
      fontFamily: Fonts.bodyBold,
      fontSize: 10.5,
      color: colors.text,
      backgroundColor: 'rgba(0,0,0,0.5)',
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: Radius.pill,
      overflow: 'hidden',
    },
  });

import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { NavigationBar } from 'expo-navigation-bar';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Avatar from '@/components/Avatar';
import ConfirmModal from '@/components/ConfirmModal';
import Icon from '@/components/Icon';
import OptionsSheet from '@/components/OptionsSheet';
import ReportSheet from '@/components/ReportSheet';
import { Fonts, Spacing, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { errorMessage } from '@/lib/errors';
import { cachedImageSource } from '@/lib/mediaUtils';
import { removeStory } from '@/lib/moderation';
import { fetchMyMembership, fetchRoomBySlug } from '@/lib/rooms';
import { relativeTime } from '@/lib/posts';
import { fetchActiveStories, signStoryUrls, type Story } from '@/lib/stories';

/**
 * Ported from app_reference/src/screens/StoryViewer.jsx, but grouped by
 * author rather than the mock's own flat STORIES[index] behavior — real
 * Instagram-style Stories page through one author's stories at a time,
 * then move to the next author, not interleave everyone's stories into
 * one sequence. (Caught in live device testing: the mock's flat-list
 * behavior was ported faithfully at first, and looked wrong immediately
 * once more than one account actually had an active story.) The mock's
 * reply input and like button are deliberately absent — not in Phase 7's
 * roadmap checklist, and a control that doesn't persist anything (same
 * standard Phase 5's PostCard was held to) is worse than not showing one.
 *
 * Author order matches the ring row's (dedupeStoryAuthors() in
 * c/[communityId]/index.tsx — first appearance in the oldest-first query,
 * same source data, so the two never disagree about ordering).
 *
 * Each story auto-advances once its progress segment fills, matching
 * Instagram's own behavior rather than the mock's static bars (which
 * never moved on their own). An image gets a fixed IMAGE_DURATION_MS;
 * a video's segment tracks its actual playback position via expo-video's
 * `timeUpdate` event and advances on `playToEnd`, not a fixed timer —
 * a 3-second clip and a 30-second one should each get their own real
 * length, not the same arbitrary duration.
 *
 * Progress is an Animated.Value, not React state — a `setState` tick
 * every 50ms (the first version of this did exactly that, via
 * setInterval) forces the whole screen through a React re-render 20
 * times a second, which is exactly the kind of thing that looks janky
 * on a real device even though it's invisible in isolation. Animated
 * updates the native view's `transform` directly, bypassing React's
 * render cycle entirely — `useNativeDriver: true` for the image timer
 * moves the whole animation onto the UI thread, and video's per-tick
 * `.setValue()` calls skip the render cycle the same way regardless.
 * Width itself can't be animated on the native driver (only transform
 * and opacity can), hence `scaleX` + `transformOrigin: 'left'` instead
 * of animating `width` directly.
 */
const IMAGE_DURATION_MS = 5000;

export default function StoryViewer() {
  const { communityId, authorId } = useLocalSearchParams<{ communityId: string; authorId?: string }>();
  const colors = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [stories, setStories] = useState<Story[] | null>(null);
  const [mediaUrls, setMediaUrls] = useState<Map<string, string>>(new Map());
  const [authorIndex, setAuthorIndex] = useState(0);
  const [storyIndex, setStoryIndex] = useState(0);
  const [roomName, setRoomName] = useState('');
  const { session } = useAuth();
  const userId = session?.user.id;
  // Owner/admin/mod of this Room: offered "Remove story" on other
  // people's stories (remove_story() checks they outrank the author).
  const [canModerate, setCanModerate] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [reporting, setReporting] = useState(false);
  /** Blocked from the report sheet; their stories leave the viewer once it closes. */
  const [blockedViaReport, setBlockedViaReport] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Created once in state rather than a ref, as Skeleton.tsx's is: the
  // progress bar reads this during render for its scaleX, and reading
  // `ref.current` during render makes the React Compiler skip the screen.
  const [progressAnim] = useState(() => new Animated.Value(0));
  const runningAnimation = useRef<Animated.CompositeAnimation | null>(null);

  const load = useCallback(async () => {
    // .catch() rather than try/catch: the React Compiler can't compile the
    // conditionals below inside a `try`, and skips the whole screen.
    setError(null);
    const loadStories = async () => {
      const room = await fetchRoomBySlug(communityId);
      if (!room) return;
      setRoomName(room.name);
      if (userId) {
        fetchMyMembership(room.id, userId)
          .then((m) => setCanModerate(m?.join_state === 'approved' && m.role !== 'member'))
          .catch(() => {});
      }
      const active = await fetchActiveStories(room.id);
      setStories(active);
      if (active.length > 0) {
        const signed = await signStoryUrls(active.map((s) => s.media_url));
        setMediaUrls(signed);
      }

      const authorOrder = groupByAuthor(active).map(([id]) => id);
      const startAt = authorId ? authorOrder.indexOf(authorId) : 0;
      setAuthorIndex(startAt >= 0 ? startAt : 0);
      setStoryIndex(0);
    };
    await loadStories().catch((e) => {
      setError(errorMessage(e, 'Failed to load stories.'));
    });
  }, [communityId, authorId, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function goHome() {
    router.back();
  }

  // After goHome(), which it calls: a function declaration referenced before
  // it's defined is a hoisted reference the React Compiler won't rewrite.
  async function handleRemoveStory(storyId: string) {
    setError(null);
    // Outside the try: the React Compiler can't compile `??` inside one.
    const remaining = (stories ?? []).filter((s) => s.id !== storyId);
    try {
      await removeStory(storyId);
      if (remaining.length === 0) {
        goHome();
        return;
      }
      setStories(remaining);
    } catch (e) {
      setError(errorMessage(e, 'Could not remove that story.'));
    }
  }

  const groups = useMemo(() => (stories ? groupByAuthor(stories) : []), [stories]);

  const prev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
    } else if (authorIndex > 0) {
      const prevGroup = groups[authorIndex - 1];
      setAuthorIndex((a) => a - 1);
      setStoryIndex(prevGroup[1].length - 1);
    } else {
      goHome();
    }
  }, [storyIndex, authorIndex, groups]);

  const next = useCallback(() => {
    const current = groups[authorIndex];
    if (current && storyIndex < current[1].length - 1) {
      setStoryIndex((i) => i + 1);
    } else if (authorIndex < groups.length - 1) {
      setAuthorIndex((a) => a + 1);
      setStoryIndex(0);
    } else {
      goHome();
    }
  }, [storyIndex, authorIndex, groups]);

  const currentStoryId = groups[authorIndex]?.[1][storyIndex]?.id;
  const currentStoryKind = groups[authorIndex]?.[1][storyIndex]?.kind;
  const menuOpen = optionsOpen || confirmingRemove || reporting;

  // The latest `next`, so the auto-advance effect below doesn't depend on
  // it. `next` takes a new identity every time the story index moves, so
  // depending on it would restart the very timer that just advanced the
  // story — which is what the old eslint-disable was really avoiding.
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  // setValue() is a direct mutation, not a React setState call — no
  // re-render, and nothing for react-hooks/set-state-in-effect to flag.
  const handleVideoProgress = useCallback((fraction: number) => progressAnim.setValue(fraction), [progressAnim]);

  // Auto-advance timer for images only — video's is driven by StoryVideo's
  // playToEnd/timeUpdate listeners below, since a fixed duration would be
  // wrong for anything but a coincidentally IMAGE_DURATION_MS-long clip.
  useEffect(() => {
    runningAnimation.current?.stop();
    progressAnim.setValue(0);
    if (!currentStoryId) return;
    if (currentStoryKind !== 'image') return;
    // Paused (and restarted from zero afterwards) while the options sheet
    // or its confirmation is open, so the story can't advance underneath.
    if (menuOpen) return;

    const animation = Animated.timing(progressAnim, {
      toValue: 1,
      duration: IMAGE_DURATION_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    runningAnimation.current = animation;
    animation.start(({ finished }) => {
      if (finished) nextRef.current();
    });
    return () => animation.stop();
    // The id and kind of the displayed story are what this actually depends
    // on, and they change exactly when it does — whether from a manual tap
    // or an auto-advance. Reading `next` through a ref keeps the list
    // honest rather than suppressed.
  }, [currentStoryId, currentStoryKind, progressAnim, menuOpen]);

  if (stories === null) {
    return (
      <SafeAreaView style={[styles.container, styles.centered]} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <NavigationBar style="light" />
        {error ? (
          <>
            <Text style={styles.loadErrorText}>{error}</Text>
            <Pressable onPress={load} hitSlop={8} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color="rgba(242,230,212,.9)" />
        )}
      </SafeAreaView>
    );
  }

  if (error || groups.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <NavigationBar style="light" />
        <View style={styles.header}>
          <Text style={styles.headingText} numberOfLines={1}>
            {communityId}
          </Text>
          <Pressable onPress={goHome} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={22} color="rgba(242,230,212,.9)" />
          </Pressable>
        </View>
        <View style={styles.empty}>
          <Text style={styles.body}>{error ?? 'No active stories.'}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const [, authorStories] = groups[authorIndex] ?? groups[0];
  const story = authorStories[storyIndex] ?? authorStories[0];
  const url = mediaUrls.get(story.media_url);

  return (
    <View style={styles.container}>
      {/* Dark in both modes, like the clips viewer, so light icons on both
          system bars whatever the root layout sets for the app's mode. */}
      <StatusBar style="light" />
      <NavigationBar style="light" />
      {url && (
        story.kind === 'video' ? (
          <StoryVideo key={story.id} uri={url} onProgress={handleVideoProgress} onEnd={next} />
        ) : (
          <Image source={cachedImageSource(url)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
        )
      )}
      <LinearGradient colors={['rgba(0,0,0,.65)', 'transparent']} style={styles.topShade} />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,.75)']} style={styles.bottomShade} />

      <SafeAreaView edges={['top', 'bottom']} style={styles.foreground}>
        <View style={styles.progressRow}>
          {authorStories.map((s, i) => (
            <View key={s.id} style={styles.progressTrack}>
              {i < storyIndex ? (
                <View style={[styles.progressFill, styles.progressFillStatic]} />
              ) : i === storyIndex ? (
                <Animated.View
                  style={[styles.progressFill, styles.progressFillAnimated, { transform: [{ scaleX: progressAnim }] }]}
                />
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.headerRow}>
          <Avatar gradient={story.author_id ?? 'mara'} photoPath={story.authorAvatarPath} letter={story.authorName.charAt(0).toUpperCase()} size={36} ring />
          <View style={styles.headerText}>
            <Text style={styles.authorName}>{story.authorHandle || story.authorName}</Text>
            <Text style={styles.headerMeta}>
              {roomName} · {relativeTime(story.created_at)}
            </Text>
          </View>
          {!!userId && (
            <Pressable onPress={() => setOptionsOpen(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Story options">
              <Icon name="dotsH" size={21} color="rgba(242,230,212,.9)" />
            </Pressable>
          )}
          <Pressable onPress={goHome} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={21} color="rgba(242,230,212,.9)" />
          </Pressable>
        </View>

        <Pressable onPress={prev} style={styles.prevZone} accessibilityLabel="Previous story" />
        <Pressable onPress={next} style={styles.nextZone} accessibilityLabel="Next story" />

        <View style={styles.spacer} />

        {error && <Text style={styles.errorText}>{error}</Text>}

        {story.caption && (
          <View style={styles.captionWrap}>
            <Text style={styles.caption}>{story.caption}</Text>
          </View>
        )}
      </SafeAreaView>
      <OptionsSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        options={[
          ...(story.author_id !== userId
            ? [
                {
                  key: 'report',
                  label: 'Report story',
                  icon: 'alertCircle' as const,
                  destructive: true,
                  onPress: () => {
                    setOptionsOpen(false);
                    setReporting(true);
                  },
                },
              ]
            : []),
          ...(story.author_id === userId || canModerate
            ? [
                {
                  key: 'remove',
                  label: story.author_id === userId ? 'Delete story' : 'Remove story',
                  icon: 'trash' as const,
                  destructive: true,
                  onPress: () => {
                    setOptionsOpen(false);
                    setConfirmingRemove(true);
                  },
                },
              ]
            : []),
        ]}
      />
      <ReportSheet
        target={
          reporting
            ? {
                type: 'story',
                id: story.id,
                noun: 'story',
                blockUser: story.author_id ? { id: story.author_id, handle: story.authorHandle } : undefined,
              }
            : null
        }
        onBlocked={setBlockedViaReport}
        onClose={() => {
          setReporting(false);
          const blocked = blockedViaReport;
          setBlockedViaReport(null);
          if (!blocked) return;
          // The server now hides this author's stories from the viewer; drop
          // them here too, and leave if nothing's left to show.
          const remaining = (stories ?? []).filter((s) => s.author_id !== blocked);
          if (remaining.length === 0) goHome();
          else setStories(remaining);
        }}
      />
      <ConfirmModal
        visible={confirmingRemove}
        title={story.author_id === userId ? 'Delete this story?' : 'Remove this story?'}
        body={
          story.author_id === userId
            ? "It'll disappear for everyone now instead of in 24 hours."
            : "It'll disappear for everyone now and be recorded in the Room's moderation log."
        }
        confirmLabel={story.author_id === userId ? 'Delete' : 'Remove'}
        onCancel={() => setConfirmingRemove(false)}
        onConfirm={() => {
          setConfirmingRemove(false);
          handleRemoveStory(story.id);
        }}
      />
    </View>
  );
}

/** Preserves first-appearance order from the oldest-first query — the same order dedupeStoryAuthors() derives the ring row from. */
function groupByAuthor(stories: Story[]): [string, Story[]][] {
  const order: string[] = [];
  const map = new Map<string, Story[]>();
  for (const s of stories) {
    const key = s.author_id ?? s.id;
    if (!map.has(key)) {
      map.set(key, []);
      order.push(key);
    }
    map.get(key)!.push(s);
  }
  return order.map((key) => [key, map.get(key)!]);
}

/**
 * Not looped — a story video is meant to play through once and then
 * advance, the same as an image's fixed-duration timer. `timeUpdate`
 * only fires at all once `timeUpdateEventInterval` is set (0 — the
 * expo-video default — means it never fires); 0.1s is frequent enough
 * for a smooth-looking progress bar without flooding re-renders.
 */
function StoryVideo({ uri, onProgress, onEnd }: { uri: string; onProgress: (fraction: number) => void; onEnd: () => void }) {
  // Cached on the phone (lib/video-cache.ts): watching a story again, or
  // going back to it, doesn't download it again that day.
  const player = useVideoPlayer({ uri, useCaching: true }, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.play();
  });

  useEffect(() => {
    const progressSub = player.addListener('timeUpdate', ({ currentTime }) => {
      if (player.duration > 0) onProgress(Math.min(1, currentTime / player.duration));
    });
    const endSub = player.addListener('playToEnd', onEnd);
    return () => {
      progressSub.remove();
      endSub.remove();
    };
  }, [player, onProgress, onEnd]);

  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c0a08',
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[6],
    paddingTop: Spacing[4],
    paddingBottom: Spacing[4],
  },
  // Fixed light-on-dark colors below, not `colors.*` — this whole screen
  // is a permanently-dark surface regardless of the app's own Light/Dark
  // mode (like every other story-viewer UI), so a theme-driven color
  // would go near-invisible in Light mode. Matches the cream established
  // elsewhere in this file (the real story view's own close icon/caption/
  // header-meta), found and fixed during the loading/empty/error-state
  // audit, 2026-09-15 — nothing here had been checked against Light mode
  // on a real device before.
  headingText: {
    fontFamily: Fonts.heading,
    fontSize: 17,
    color: 'rgba(242,230,212,.9)',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: 'rgba(242,230,212,.6)',
  },
  topShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  bottomShade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 220,
  },
  foreground: {
    flex: 1,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(242,230,212,.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: 'rgba(242,230,212,.95)',
  },
  progressFillStatic: {
    width: '100%',
  },
  progressFillAnimated: {
    width: '100%',
    // scaleX animates from the left edge, not the center RN defaults
    // to — without this, the fill would appear to grow from the middle
    // outward instead of filling left-to-right like a loading bar.
    transformOrigin: 'left',
  },
  loadErrorText: {
    marginHorizontal: Spacing[6],
    fontFamily: Fonts.body,
    fontSize: 15,
    color: 'rgba(242,230,212,.9)',
    textAlign: 'center',
  },
  retryText: {
    marginTop: Spacing[3],
    fontFamily: Fonts.bodyBold,
    fontSize: 15,
    color: 'rgba(242,230,212,.9)',
    textDecorationLine: 'underline',
  },
  errorText: {
    marginHorizontal: Spacing[4],
    marginBottom: Spacing[3],
    fontFamily: Fonts.body,
    fontSize: 14,
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,.6)',
    textShadowRadius: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  headerText: {
    flex: 1,
  },
  authorName: {
    fontFamily: Fonts.bodyBold,
    fontSize: 14,
    color: 'rgba(242,230,212,.9)',
  },
  headerMeta: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: 'rgba(242,230,212,.6)',
  },
  prevZone: {
    position: 'absolute',
    left: 0,
    top: 120,
    bottom: 120,
    width: '33%',
  },
  nextZone: {
    position: 'absolute',
    right: 0,
    top: 120,
    bottom: 120,
    width: '67%',
  },
  spacer: {
    flex: 1,
  },
  captionWrap: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  caption: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,.42)',
    fontFamily: Fonts.body,
    fontSize: 14.5,
    lineHeight: 20,
    color: 'rgba(242,230,212,.9)',
    maxWidth: 270,
  },
});

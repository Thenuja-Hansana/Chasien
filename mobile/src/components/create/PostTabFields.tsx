import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import ConfirmModal from '@/components/ConfirmModal';
import ReviewDetails from '@/components/create/ReviewDetails';
import Icon from '@/components/Icon';
import PostMediaCarousel, { FEED_MEDIA_MAX_HEIGHT_FRACTION, type CarouselMediaItem } from '@/components/PostMediaCarousel';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PickedMedia } from '@/lib/media';
import { feedShapeAspectRatio, type FeedShape } from '@/lib/mediaUtils';
import type { TaggedPerson } from '@/lib/posts';

function toCarouselItem(media: PickedMedia, shape: FeedShape): CarouselMediaItem {
  // A lone video in a Post is a clip in the feed (isClipPost), so carry its
  // displayed aspect for the same fill the feed will use.
  if (media.kind === 'video') {
    return { url: media.uri, kind: 'video', videoAspect: media.width && media.height ? media.width / media.height : null };
  }
  // An edited photo's preview file is already cropped to the shape, so the
  // carousel's crop box shows all of it; an unedited one gets center-cropped
  // to the shape, exactly as the upload will.
  return { url: media.previewUri ?? media.uri, kind: 'image', cropAspectRatio: feedShapeAspectRatio(shape) };
}

/**
 * The "review" half of the Post tab, shown after "Next" — Instagram's New
 * Post screen: the media first, previewed at exactly the size and crop the
 * feed will draw it, then the post's details below it as a scrolling list.
 *
 * "Exactly" is literal, not approximate: the preview is the feed's own
 * PostMediaCarousel with the feed's own height cap, and each photo is
 * drawn as the crop `compressImageForUpload('feed')` will make on upload,
 * in the post's one shared `shape` (`cropAspectRatio` — see
 * PostMediaCarousel's comment). The composer's ScrollView padding matches
 * PostCard's, so the width matches too. Don't swap this for a
 * separately-styled preview; the two would drift apart.
 *
 * Only ever rendered once `media` is non-empty (create-post.tsx flips back
 * to the 'pick' phase, MediaGridPicker, whenever it would otherwise go
 * empty). "Add more" under the media goes back to the camera and gallery
 * with everything kept, as the header's back arrow does; it's there
 * because a photo just taken lands here, and the next shot has to be
 * findable (Thenuja, 2026-12-07).
 */
export default function PostTabFields({
  text,
  onChangeText,
  media,
  shape,
  initialIndex,
  onRemoveMedia,
  onEditPhoto,
  onAddMore,
  canAddMore,
  onVideoNaturalSize,
  tags,
  onOpenTags,
  location,
  onOpenLocation,
  onClearLocation,
  submitting,
}: {
  text: string;
  onChangeText: (v: string) => void;
  media: PickedMedia[];
  shape: FeedShape;
  /** The slide to open on: the shot just taken, or the first. Read once, when the screen opens. */
  initialIndex: number;
  onRemoveMedia: (index: number) => void;
  onEditPhoto: (index: number) => void;
  onAddMore: () => void;
  /** False once the post is at its item limit. */
  canAddMore: boolean;
  /** The first slide's raw video track size, for a recording that came without a size (see create-post.tsx). */
  onVideoNaturalSize: (width: number, height: number) => void;
  tags: TaggedPerson[];
  onOpenTags: () => void;
  /** '' when none is set. */
  location: string;
  onOpenLocation: () => void;
  onClearLocation: () => void;
  submitting: boolean;
}) {
  const colors = useTheme();
  const carouselMedia = useMemo(() => media.map((item) => toCarouselItem(item, shape)), [media, shape]);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const currentIndex = Math.min(activeIndex, media.length - 1);
  // The item waiting on "Remove this …?". Removing used to happen on the
  // first tap of a small ×, and a photo taken with the in-app camera exists
  // nowhere else, so it was gone (Thenuja, 2026-12-07).
  const [removingIndex, setRemovingIndex] = useState<number | null>(null);
  const removing = removingIndex !== null ? media[removingIndex] : undefined;
  const removingNoun = removing?.kind === 'video' ? 'video' : 'photo';

  return (
    <View style={styles.wrap}>
      <View>
        <PostMediaCarousel
          media={carouselMedia}
          maxHeightFraction={FEED_MEDIA_MAX_HEIGHT_FRACTION}
          initialIndex={initialIndex}
          onActiveIndexChange={setActiveIndex}
          onVideoNaturalSize={onVideoNaturalSize}
          clipFill={media.length === 1 && media[0].kind === 'video'}
          videoControls={!(media.length === 1 && media[0].kind === 'video')}
        />
        {media.length > 0 && (
          <Pressable
            style={styles.remove}
            onPress={() => setRemovingIndex(currentIndex)}
            disabled={submitting}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={media.length > 1 ? `Remove item ${currentIndex + 1} of ${media.length}` : 'Remove'}
          >
            <Icon name="trash" size={15} color="#ffffff" strokeWidth={2.25} />
          </Pressable>
        )}
        {/* Photos only — the app has no way to process video. */}
        {media[currentIndex]?.kind === 'image' && (
          <Pressable
            style={styles.editPill}
            onPress={() => onEditPhoto(currentIndex)}
            disabled={submitting}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={media.length > 1 ? `Edit photo ${currentIndex + 1} of ${media.length}` : 'Edit photo'}
          >
            <Icon name="crop" size={14} color="#ffffff" strokeWidth={2.25} />
            <Text style={styles.editPillText}>Edit</Text>
          </Pressable>
        )}
      </View>

      {canAddMore && (
        <Pressable
          style={[styles.addMore, { borderColor: colors.divider }]}
          onPress={onAddMore}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="Add more photos or videos"
        >
          <Icon name="plus" size={18} color={colors.accent.DEFAULT} />
          <Text style={[styles.addMoreText, { color: colors.accent[300] }]}>Add more</Text>
        </Pressable>
      )}

      <ReviewDetails
        text={text}
        onChangeText={onChangeText}
        tags={tags}
        onOpenTags={onOpenTags}
        location={location}
        onOpenLocation={onOpenLocation}
        onClearLocation={onClearLocation}
        submitting={submitting}
      />

      <ConfirmModal
        visible={removing !== undefined}
        title={`Remove this ${removingNoun}?`}
        body={
          // A gallery item has an assetId; anything else was taken with the
          // in-app camera, which saves only to this draft.
          removing?.assetId
            ? `It comes out of this post. It stays in your gallery.`
            : `You took this ${removingNoun} in Chasien, so it isn't saved anywhere else. Removing it deletes it.`
        }
        confirmLabel="Remove"
        onCancel={() => setRemovingIndex(null)}
        onConfirm={() => {
          if (removingIndex !== null) onRemoveMedia(removingIndex);
          setRemovingIndex(null);
        }}
      />
    </View>
  );
}

// Overlay controls sit on the media itself, so fixed white-on-dark in both
// themes. (The theme-dependent caption and rows moved to ReviewDetails.)
const styles = StyleSheet.create({
  wrap: {
    gap: Spacing[3],
  },
  remove: {
    position: 'absolute',
    left: 10,
    top: 10,
    width: 28,
    height: 28,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editPill: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editPillText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 12,
    color: '#ffffff',
  },
  // Themed colours are set inline (useTheme); the same dashed outline as
  // New Story's pick buttons.
  addMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[2],
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  addMoreText: {
    fontFamily: Fonts.bodySemibold,
    fontSize: 13.5,
  },
});

import * as ImagePicker from 'expo-image-picker';

import { CLIP_TOO_LONG_MESSAGE, MAX_CLIP_SECONDS } from '@/constants/limits';
import {
  compressImageForUpload,
  deleteMedia,
  randomId,
  signBucketUrls,
  uploadBase64,
  uploadVideoFile,
  type FeedShape,
  type MediaFraming,
  type PhotoEdit,
  type PickedImage,
  type VideoUploadStatus,
} from '@/lib/mediaUtils';

/**
 * The one place that knows *where post media* physically lives (chat
 * attachments have their own lib/messageMedia.ts, sharing the compress/
 * upload/sign internals in lib/mediaUtils.ts but not this bucket).
 *
 * `docs/architecture.md` picks Cloudflare R2 as the eventual home, for
 * its zero egress fees — the single biggest cost lever once image volume
 * grows. R2 can't be provisioned or verified locally though (no
 * emulator, real credentials required), and every phase so far has held
 * itself to "verified against the live local stack." So this runs on
 * Supabase Storage, which the local stack already provides, and the swap
 * to R2 lands in Phase 11 alongside the rest of the hosted-backend work
 * (docs/roadmap.md already lists the bucket there).
 *
 * Everything outside this module — create-post, the feed, post detail —
 * only ever sees `uploadPostMedia()` and `signMediaUrls()`, so that swap
 * is a change to this file, not a change to every screen.
 */

const BUCKET = 'post-media';

export type { PickedImage };

export type PickImageOptions = {
  /** Shows the OS's own crop UI before returning — Android gets crop +
   *  rotate, iOS gets crop only (and iOS always crops to a square,
   *  ignoring `aspect` — an expo-image-picker platform limitation, not
   *  something this app controls). */
  allowsEditing?: boolean;
  /** Android-only; iOS's crop rectangle is always square. */
  aspect?: [number, number];
};

/** Returns null when the user cancels or declines the permission prompt. */
export async function pickImage(options: PickImageOptions = {}): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1, // Compression happens in compressImageForUpload() — don't do it twice.
    allowsEditing: options.allowsEditing,
    aspect: options.aspect,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  return { uri: asset.uri, width: asset.width, height: asset.height };
}

/**
 * An image's `uri`/`width`/`height` always stay the untouched original.
 * The Post composer's photo editor only ever adds `edit` (applied to that
 * original at upload) and `previewUri` (a rendered JPEG of the result, for
 * display only) — so re-editing always starts from full quality.
 *
 * `assetId` is set only on items picked from the in-app gallery grid
 * (MediaGridPicker). It's how the grid recognises photos already in a post
 * when the author goes back to it — ticking them again instead of adding
 * the same photo twice.
 */
export type PickedMedia =
  | ({ kind: 'image'; assetId?: string; edit?: PhotoEdit; previewUri?: string } & PickedImage)
  | {
      kind: 'video';
      uri: string;
      assetId?: string;
      /**
       * Displayed (rotation-corrected) size, when known: expo-media-library's
       * asset size already accounts for the rotation flag, unlike expo-video's
       * track size. Unset for an in-app camera recording until the composer
       * works it out (see create-post.tsx).
       */
      width?: number;
      height?: number;
      /** Clip framing from the photo editor, applied in the feed (20260917100000_clip_framing.sql). */
      framing?: MediaFraming;
    };

function assetToPickedMedia(asset: ImagePicker.ImagePickerAsset): PickedMedia {
  if (asset.type === 'video') return { kind: 'video', uri: asset.uri };
  return { kind: 'image', uri: asset.uri, width: asset.width, height: asset.height };
}

/**
 * Stories (Phase 7) accept either kind, from either source — the only
 * media picker in the app that does. A video is shrunk on the phone and
 * uploaded by `uploadVideoFile()` (lib/mediaUtils.ts), as post clips are.
 */
export async function pickImageOrVideo(): Promise<PickedMedia | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    quality: 1,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  // The picker gives a video's length in milliseconds. The OS's own picker
  // can't be told to hide long videos, so the check comes after the pick
  // and the caller shows the message (create-story.tsx, via errorMessage()).
  if (asset.type === 'video' && (asset.duration ?? 0) > MAX_CLIP_SECONDS * 1000) {
    throw new Error(CLIP_TOO_LONG_MESSAGE);
  }
  return assetToPickedMedia(asset);
}

/**
 * Opens the OS's own camera app to take a photo or record a video, one or
 * the other (stories' "Take photo" and "Record video"). Returns null when
 * the user cancels or declines the permission prompt.
 *
 * One kind per call because Android's camera app is asked for either a
 * photo (`ACTION_IMAGE_CAPTURE`) or a video (`ACTION_VIDEO_CAPTURE`),
 * never both. Asked for both, expo-image-picker sends the photo request
 * (`ImagePickerOptions.kt`), so a single "photo or video" button could
 * never record on Android (found 2026-12-07).
 *
 * Call this only from a tap handler: on web the browser silently blocks
 * `launchCameraAsync` unless a user interaction starts it.
 */
export async function captureWithCamera(kind: 'image' | 'video'): Promise<PickedMedia | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: kind === 'video' ? ['videos'] : ['images'],
    quality: 1,
    // The OS camera stops recording by itself at the limit.
    videoMaxDuration: MAX_CLIP_SECONDS,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  // In case a camera app ignores the limit: the same check as a gallery pick.
  if (asset.type === 'video' && (asset.duration ?? 0) > MAX_CLIP_SECONDS * 1000) {
    throw new Error(CLIP_TOO_LONG_MESSAGE);
  }
  return assetToPickedMedia(asset);
}

/** IG's own composer cap. create_post() refuses an 11th too (20261002120000), as it does a 5th poll option — MAX_POLL_OPTIONS in components/create/PollTabFields.tsx — so this number has to match the function's. Also MediaGridPicker.tsx's cap on how many gallery items can be selected for a single Post. */
export const MAX_POST_MEDIA_ITEMS = 10;

/**
 * Uploads one post media item (image or video) and returns its storage
 * path (NOT a URL — the bucket is private, so a stored URL would be a
 * signed one that expires; `post_media.url` holds this stable path and
 * reading goes through `signMediaUrls()` at render time).
 *
 * The `{roomId}/{userId}/{uuid}` shape isn't cosmetic: the bucket's RLS
 * policies parse both segments back out to answer "is the caller a
 * member of this Room" and "does the caller own this object" — see
 * supabase/migrations/20260814063412_post_media_storage.sql. Branches
 * exactly like stories.ts's createStory(): video is shrunk on the phone
 * and uploaded by `uploadVideoFile()`, reporting its progress through
 * `onVideoStatus`; image goes through the same 'feed' crop/compress every
 * single-image post already used — in the post's `shape` (every photo in a
 * post shares one), with the photo editor's crop/rotate/flip applied if it
 * has one.
 */
export async function uploadPostMedia(
  media: PickedMedia,
  roomId: string,
  userId: string,
  options: { shape?: FeedShape; onVideoStatus?: (status: VideoUploadStatus) => void } = {},
): Promise<string> {
  if (media.kind === 'video') {
    const path = `${roomId}/${userId}/${randomId()}.mp4`;
    await uploadVideoFile(BUCKET, path, media.uri, options.onVideoStatus);
    return path;
  }
  const base64 = await compressImageForUpload(media, 'feed', { shape: options.shape, edit: media.edit });
  const path = `${roomId}/${userId}/${randomId()}.jpg`;
  await uploadBase64(BUCKET, path, base64, 'image/jpeg');
  return path;
}

/** Best-effort — used to clean up media whose post row failed to insert. Never throws. */
export async function deletePostMedia(path: string): Promise<void> {
  await deleteMedia(BUCKET, path);
}

export function signMediaUrls(paths: string[]) {
  return signBucketUrls(BUCKET, paths);
}

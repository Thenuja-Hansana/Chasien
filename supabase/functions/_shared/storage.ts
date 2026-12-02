// Where Chasien's files live, behind one seam: presigned S3 URLs.
//
// Production: Cloudflare R2, one bucket (chasien-media), the five old
// Supabase Storage bucket names as key prefixes: <kind>/<path>, where
// <path> is what the database already stores (Phase 11 slice 6,
// decision-log 2026-12-02). Locally: the local stack's own Supabase
// Storage, through its S3-compatible endpoint, standing in for R2 with
// the same code. Both refuse an upload whose size or type differs from
// the one signed into its URL (tested 2026-12-02), which is what lets
// the `media` Edge Function lock an upload to exactly what it checked.
//
// Configured by five secrets on the hosted project (docs/hosting.md
// step 10):
//   STORAGE_S3_ENDPOINT          https://<account id>.r2.cloudflarestorage.com
//   STORAGE_S3_REGION            auto
//   STORAGE_S3_ACCESS_KEY_ID     an R2 account API token's key pair,
//   STORAGE_S3_SECRET_ACCESS_KEY   Object Read & Write on that bucket only
//   STORAGE_S3_BUCKET            chasien-media
// and optionally STORAGE_S3_PUBLIC_ENDPOINT, the address the app is given
// in its URLs, when it differs from the one this code calls (only locally).
//
// With none of them set, it runs only on the local stack (SUPABASE_URL is
// http://kong:8000 inside its edge runtime), with the local defaults below,
// and refuses anywhere else rather than guess. The local key pair is the
// Supabase CLI's fixed default for every local stack (`supabase status`:
// S3_PROTOCOL_ACCESS_KEY_ID / _SECRET), as public as the demo anon key in
// seed.sql, and only good against 127.0.0.1.
//
// Two addresses locally because the URL's host is part of its signature:
// the app reaches storage at 127.0.0.1:54321, while this code runs inside
// Docker, where 127.0.0.1 is its own container. It calls
// host.docker.internal:54321, the same port on this machine. Not
// kong:8000, the gateway's address on Docker's network: requests signed
// for that host are refused with SignatureDoesNotMatch, while ones signed
// for host.docker.internal:54321 pass (tested 2026-12-02). Same idea as
// PUBLIC_FUNCTIONS_URL in request-room-verification.
import { AwsClient, AwsV4Signer } from 'npm:aws4fetch@1.0.20';

export const KINDS = ['post-media', 'story-media', 'message-media', 'room-media', 'profile-media'] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (value: unknown): value is Kind => typeof value === 'string' && (KINDS as readonly string[]).includes(value);

/** How long an upload URL works. Checked when the upload starts, so a slow 25 MB clip still finishes. */
export const UPLOAD_URL_TTL_SECONDS = 10 * 60;
/** Same as the app's SIGNED_URL_TTL_SECONDS: long enough to scroll a list, short enough that a leaked URL dies quickly. */
export const READ_URL_TTL_SECONDS = 60 * 60;
/**
 * A video's read URL is the same all day, so the phone's video cache
 * (expo-video `useCaching`, keyed by the full URL on Android and by its
 * hash on iOS) finds it again: in the feed, the clips viewer and the
 * stories, on every loop and every reload that day. It's signed as of the
 * start of the day (UTC) and works for 48 hours from then, so a URL handed
 * out late in the day still has at least a day left. Thenuja's choice,
 * 2026-12-02 (decision-log): the price is that a copied video URL works
 * for up to 48 hours instead of one.
 */
export const STABLE_READ_TTL_SECONDS = 48 * 60 * 60;

const LOCAL_SUPABASE_URL = 'http://kong:8000';
const LOCAL = {
  endpoint: 'http://host.docker.internal:54321/storage/v1/s3',
  publicEndpoint: 'http://127.0.0.1:54321/storage/v1/s3',
  region: 'local',
  accessKeyId: '625729a08b95bf1b7ff351a663f3a23c',
  secretAccessKey: '850181e4652dd023b7a98c58ae0d2d34bd487ee0cc3254aed6eda37307425907',
  bucket: 'chasien-media',
};

type Config = typeof LOCAL;

function config(): Config {
  const endpoint = Deno.env.get('STORAGE_S3_ENDPOINT');
  if (!endpoint) {
    if (Deno.env.get('SUPABASE_URL') !== LOCAL_SUPABASE_URL) {
      throw new Error('File storage is not configured: set the STORAGE_S3_* secrets (docs/hosting.md step 10).');
    }
    return LOCAL;
  }
  const required = (name: string) => {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`File storage is not configured: ${name} is missing (docs/hosting.md step 10).`);
    return value;
  };
  return {
    endpoint,
    publicEndpoint: Deno.env.get('STORAGE_S3_PUBLIC_ENDPOINT') ?? endpoint,
    region: Deno.env.get('STORAGE_S3_REGION') ?? 'auto',
    accessKeyId: required('STORAGE_S3_ACCESS_KEY_ID'),
    secretAccessKey: required('STORAGE_S3_SECRET_ACCESS_KEY'),
    bucket: required('STORAGE_S3_BUCKET'),
  };
}

/** The object key for a stored path: the kind is the prefix. */
export const objectKey = (kind: Kind, path: string) => `${kind}/${path}`;

const objectUrl = (base: string, bucket: string, key: string) =>
  `${base}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;

async function presign(
  method: 'GET' | 'PUT',
  key: string,
  ttlSeconds: number,
  headers: Record<string, string> = {},
  /** Sign as of this moment (`YYYYMMDDTHHMMSSZ`) instead of now; see presignStableRead(). */
  datetime?: string,
) {
  const c = config();
  const url = new URL(objectUrl(c.publicEndpoint, c.bucket, key));
  url.searchParams.set('X-Amz-Expires', String(ttlSeconds));
  const signer = new AwsV4Signer({
    url: url.toString(),
    method,
    headers,
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    service: 's3',
    region: c.region,
    signQuery: true,
    // Signs every header given, so the upload must send exactly this type
    // and length.
    allHeaders: true,
    datetime,
  });
  const signed = await signer.sign();
  return signed.url.toString();
}

/** An upload URL for one file, locked to this type and size. The app sends `Content-Type: contentType`. */
export function presignUpload(key: string, contentType: string, sizeBytes: number) {
  return presign('PUT', key, UPLOAD_URL_TTL_SECONDS, { 'content-type': contentType, 'content-length': String(sizeBytes) });
}

/** A read URL for one file. Shorter where it should die sooner (an admin's look at reported media). */
export function presignRead(key: string, ttlSeconds = READ_URL_TTL_SECONDS) {
  return presign('GET', key, ttlSeconds);
}

/**
 * A read URL that's identical all day for the same file: signed as of
 * 00:00:00 UTC today, for STABLE_READ_TTL_SECONDS. A signature depends
 * only on the key, the time it's signed as of, the lifetime and the
 * credentials, so every request today gets the same URL, whoever asks
 * (only someone media_access() lets read the file is given it).
 */
export function presignStableRead(key: string, now = new Date()) {
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const datetime = dayStart.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return presign('GET', key, STABLE_READ_TTL_SECONDS, {}, datetime);
}

/** Deletes files (missing ones count as deleted). Returns the keys that failed. */
export async function deleteObjects(keys: string[]): Promise<string[]> {
  const c = config();
  const client = new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, service: 's3', region: c.region });
  const failed: string[] = [];
  for (const key of keys) {
    try {
      const res = await client.fetch(objectUrl(c.endpoint, c.bucket, key), { method: 'DELETE' });
      const text = await res.text();
      if (!res.ok && res.status !== 404) {
        failed.push(key);
        // The status and the storage's own error code, never a key.
        console.error(`storage: delete ${key} failed: ${res.status} ${/<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? text.slice(0, 120)}`);
      }
    } catch (e) {
      failed.push(key);
      console.error(`storage: delete ${key} failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return failed;
}

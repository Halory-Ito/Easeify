import { z } from "zod";
import type { NeteaseUserProfileDTO } from "./types";

export interface UserProfileApi {
  user_account(params: { cookie: string }): Promise<{ body: unknown }>;
  user_detail_new?(params: { uid: string; cookie: string }): Promise<{ body: unknown }>;
  user_detail(params: { uid: string; cookie: string }): Promise<{ body: unknown }>;
  user_level?(params: { cookie: string }): Promise<{ body: unknown }>;
}

const userId = z.coerce.string().regex(/^[1-9]\d*$/);

const profileFields = z.object({
  nickname: z.string().trim().min(1).optional(),
  avatarUrl: z.string().nullish(),
  backgroundUrl: z.string().nullish(),
  signature: z.string().nullish(),
});

const accountSchema = z.object({
  code: z.literal(200),
  account: z.object({ id: userId }).nullable().optional(),
  profile: profileFields.nullable().optional(),
});

const detailSchema = z.object({
  code: z.literal(200),
  level: z.number().int().nonnegative().optional(),
  listenSongs: z.number().int().nonnegative().optional(),
  profile: profileFields.nullable().optional(),
});

const levelSchema = z.object({
  code: z.literal(200),
  data: z.object({ level: z.number().int().nonnegative() }).optional(),
});

function sanitizeNeteaseImageUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const httpsUrl = raw.trim().replace(/^http:/i, "https:");
  return /^https:\/\/[\w.-]+\.(?:music\.)?126\.net\//i.test(httpsUrl) ? httpsUrl : undefined;
}

export async function loadUserProfile(
  api: UserProfileApi,
  cookie: string,
): Promise<NeteaseUserProfileDTO | null> {
  const account = accountSchema.safeParse((await api.user_account({ cookie })).body);
  if (!account.success || !account.data.account) return null;

  const uid = account.data.account.id;
  const accountProfile = account.data.profile ?? undefined;

  const detailRaw =
    (api.user_detail_new ? await api.user_detail_new({ uid, cookie }).catch(() => null) : null) ??
    (await api.user_detail({ uid, cookie }).catch(() => null));
  const detail = detailRaw ? detailSchema.safeParse(detailRaw.body) : null;
  let detailData = detail?.success ? detail.data : undefined;
  if (!detailData && api.user_detail_new) {
    const fallbackRaw = await api.user_detail({ uid, cookie }).catch(() => null);
    const fallback = fallbackRaw ? detailSchema.safeParse(fallbackRaw.body) : null;
    if (fallback?.success) detailData = fallback.data;
  }
  const detailProfile = detailData?.profile ?? undefined;

  let level = detailData?.level;
  if (level === undefined && api.user_level) {
    const levelRaw = await api.user_level({ cookie }).catch(() => null);
    const parsedLevel = levelRaw ? levelSchema.safeParse(levelRaw.body) : null;
    if (parsedLevel?.success) {
      level = parsedLevel.data.data?.level;
    }
  }

  const nickname = detailProfile?.nickname || accountProfile?.nickname;
  if (!nickname) return null;

  const signature =
    (detailProfile?.signature ?? accountProfile?.signature ?? "").trim() || undefined;

  return {
    uid,
    nickname,
    avatarUrl: sanitizeNeteaseImageUrl(detailProfile?.avatarUrl ?? accountProfile?.avatarUrl),
    backgroundUrl: sanitizeNeteaseImageUrl(
      detailProfile?.backgroundUrl ?? accountProfile?.backgroundUrl,
    ),
    signature,
    level,
    listenSongs: detailData?.listenSongs,
  };
}

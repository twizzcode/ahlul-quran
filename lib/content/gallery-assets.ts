import dbQuery from "@/lib/data/db-query";
import { deleteFromR2, extractKeyFromUrl, isManagedR2Url, toR2StoragePath } from "@/lib/storage/r2";

export type GalleryImageSource = {
  images: Array<{
    url: string;
  }>;
};

function getManagedGalleryAssetKey(url: string) {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return null;
  }

  if (isManagedR2Url(trimmed)) {
    return extractKeyFromUrl(trimmed);
  }

  const key = toR2StoragePath(trimmed);
  return key && !/^https?:\/\//i.test(key) ? key : null;
}

export function getManagedGalleryAssetUrls(source: GalleryImageSource) {
  return source.images
    .map((image) => getManagedGalleryAssetKey(image.url))
    .filter((key): key is string => Boolean(key));
}

export function getRemovedGalleryAssetUrls(
  previous: GalleryImageSource,
  next: GalleryImageSource
) {
  const previousKeys = new Set(getManagedGalleryAssetUrls(previous));
  const nextKeys = new Set(getManagedGalleryAssetUrls(next));

  return [...previousKeys].filter((key) => !nextKeys.has(key));
}

export async function deleteUnusedGalleryAssets(
  urls: string[],
  currentGalleryId?: string
) {
  if (urls.length === 0) {
    return;
  }

  for (const url of urls) {
    const key = getManagedGalleryAssetKey(url) ?? url;
    const usageCount = await dbQuery.galleryImage.count({
      where: {
        url: key,
        ...(currentGalleryId ? { galleryId: { not: currentGalleryId } } : {}),
      },
    });

    if (usageCount > 0) {
      continue;
    }

    try {
      await deleteFromR2(key);
    } catch (error) {
      console.error("Failed to delete gallery asset from R2:", key, error);
    }
  }
}

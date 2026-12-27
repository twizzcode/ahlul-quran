import dbQuery from "@/lib/data/db-query"
import { deleteFromR2, extractKeyFromUrl, isManagedR2Url, toR2StoragePath } from "@/lib/storage/r2"

type ArticleAssetSource = {
  coverImage?: string | null
  content?: string | null
}

const IMAGE_SRC_REGEX = /<img[^>]+src=["']([^"'<>]+)["']/gi

export function extractImageUrlsFromHtml(html: string | null | undefined) {
  if (!html) {
    return []
  }

  const urls = new Set<string>()

  for (const match of html.matchAll(IMAGE_SRC_REGEX)) {
    const src = match[1]?.trim()
    if (src) {
      urls.add(src)
    }
  }

  return [...urls]
}

export function getManagedArticleAssetKeys(source: ArticleAssetSource) {
  const keys = new Set<string>()

  const coverImageKey = source.coverImage?.trim().startsWith("/")
    ? null
    : toR2StoragePath(source.coverImage)
  if (coverImageKey && !/^https?:\/\//i.test(coverImageKey)) {
    keys.add(coverImageKey)
  }

  for (const url of extractImageUrlsFromHtml(source.content)) {
    if (isManagedR2Url(url)) {
      keys.add(extractKeyFromUrl(url))
      continue
    }

    if (url.startsWith("/")) {
      continue
    }

    const key = toR2StoragePath(url)
    if (key && !/^https?:\/\//i.test(key)) {
      keys.add(key)
    }
  }

  return keys
}

export function getManagedArticleAssetUrls(source: ArticleAssetSource) {
  return getManagedArticleAssetKeys(source)
}

export function getRemovedArticleAssetUrls(
  before: ArticleAssetSource,
  after: ArticleAssetSource,
) {
  const previousKeys = getManagedArticleAssetKeys(before)
  const nextKeys = getManagedArticleAssetKeys(after)

  return [...previousKeys].filter((key) => !nextKeys.has(key))
}

export async function deleteUnusedArticleAssets(
  urls: string[],
  excludeArticleId?: string,
) {
  const uniqueUrls = [...new Set(urls.filter(Boolean))]

  for (const url of uniqueUrls) {
    const key = isManagedR2Url(url) ? extractKeyFromUrl(url) : url
    const stillUsed = await dbQuery.article.findFirst({
      where: {
        ...(excludeArticleId
          ? {
              id: {
                not: excludeArticleId,
              },
            }
          : {}),
        OR: [
          { coverImage: key },
          { content: { contains: key } },
          { coverImage: url },
          { content: { contains: url } },
        ],
      },
      select: { id: true },
    })

    if (stillUsed) {
      continue
    }

    try {
      await deleteFromR2(key)
    } catch (error) {
      console.error("Failed to delete unused article asset from R2:", {
        url,
        error,
      })
    }
  }
}

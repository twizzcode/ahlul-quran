import { getAdminRequestContext } from "@/lib/auth/admin-session";
import { deleteFromR2, toR2StoragePath } from "@/lib/storage/r2";
import { ALLOWED_UPLOAD_FOLDERS } from "@/lib/storage/upload-folders";
import { apiError, apiSuccess } from "@/lib/utils";

export async function POST(request: Request) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const { url } = (await request.json()) as { url?: unknown };
  if (typeof url !== "string") {
    return apiError("URL file tidak valid.");
  }

  const key = toR2StoragePath(url);
  if (!key) {
    return apiError("Path file tidak valid.");
  }

  const allowed = Array.from(ALLOWED_UPLOAD_FOLDERS).some((folder) => key.startsWith(`${folder}/`));
  if (!allowed) {
    return apiError("File tidak berada di folder upload yang diizinkan.");
  }

  await deleteFromR2(key);

  return apiSuccess(null, "File berhasil dihapus.");
}

"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { R2ImageUploadField } from "@/components/shared/r2-image-upload-field";
import { Button } from "@/components/ui/button";
import { DatePickerField } from "@/components/ui/date-picker-field";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type DashboardCampaignArticleOption,
  type DashboardCampaignGalleryOption,
  type DashboardCampaignItem,
  type DashboardDonationItem,
} from "@/components/dashboard/donations/dashboard-donation-management";
import { type PendingUploadImage, uploadFileToR2 } from "@/lib/storage/upload-client";
import { formatCurrency, formatDateTime } from "@/lib/utils";

type DashboardCampaignDetailProps = {
  campaign: DashboardCampaignItem;
  donations: DashboardDonationItem[];
  articleOptions: DashboardCampaignArticleOption[];
  galleryOptions: DashboardCampaignGalleryOption[];
};

function toDateInputValue(dateIso: string | null) {
  if (!dateIso) return "";
  return dateIso.slice(0, 10);
}

export function DashboardCampaignDetail({
  campaign,
  articleOptions,
  galleryOptions,
}: DashboardCampaignDetailProps) {
  const router = useRouter();
  const [coverImage, setCoverImage] = useState(campaign.coverImage ?? "");
  const [endDate, setEndDate] = useState(toDateInputValue(campaign.endDate));
  const [statusValue, setStatusValue] = useState(campaign.isActive ? "true" : "false");
  const [linkedArticleIds, setLinkedArticleIds] = useState(
    campaign.linkedArticles.map((item) => item.id)
  );
  const [linkedGalleryIds, setLinkedGalleryIds] = useState(
    campaign.linkedGalleries.map((item) => item.id)
  );
  const [articleSearch, setArticleSearch] = useState("");
  const [gallerySearch, setGallerySearch] = useState("");
  const [pendingCoverImage, setPendingCoverImage] = useState<PendingUploadImage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const pendingCoverImageRef = useRef<PendingUploadImage | null>(null);

  useEffect(() => {
    setCoverImage(campaign.coverImage ?? "");
    setEndDate(toDateInputValue(campaign.endDate));
    setStatusValue(campaign.isActive ? "true" : "false");
    setLinkedArticleIds(campaign.linkedArticles.map((item) => item.id));
    setLinkedGalleryIds(campaign.linkedGalleries.map((item) => item.id));
  }, [campaign.coverImage, campaign.endDate, campaign.isActive, campaign.linkedArticles, campaign.linkedGalleries]);

  const linkedArticleIdSet = useMemo(() => new Set(linkedArticleIds), [linkedArticleIds]);
  const linkedGalleryIdSet = useMemo(() => new Set(linkedGalleryIds), [linkedGalleryIds]);

  const filteredArticleOptions = useMemo(() => {
    const keyword = articleSearch.trim().toLowerCase();
    if (!keyword) return articleOptions.slice(0, 50);

    return articleOptions.filter((item) => item.title.toLowerCase().includes(keyword)).slice(0, 50);
  }, [articleOptions, articleSearch]);

  const filteredGalleryOptions = useMemo(() => {
    const keyword = gallerySearch.trim().toLowerCase();
    if (!keyword) return galleryOptions.slice(0, 50);

    return galleryOptions.filter((item) => item.title.toLowerCase().includes(keyword)).slice(0, 50);
  }, [galleryOptions, gallerySearch]);

  useEffect(() => {
    pendingCoverImageRef.current = pendingCoverImage;
  }, [pendingCoverImage]);

  useEffect(() => {
    return () => {
      if (pendingCoverImageRef.current?.previewUrl) {
        URL.revokeObjectURL(pendingCoverImageRef.current.previewUrl);
      }
    };
  }, []);

  function handleCoverImageChange(value: string) {
    if (!value && pendingCoverImageRef.current?.previewUrl) {
      URL.revokeObjectURL(pendingCoverImageRef.current.previewUrl);
      setPendingCoverImage(null);
    }

    setCoverImage(value);
  }

  function handlePendingCoverImageChange(file: File | null, previewUrl: string) {
    if (pendingCoverImageRef.current?.previewUrl) {
      URL.revokeObjectURL(pendingCoverImageRef.current.previewUrl);
    }

    setPendingCoverImage(file ? { file, previewUrl } : null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setErrorMessage("");
    setIsSubmitting(true);

    const formData = new FormData(form);
    const title = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const targetAmount = Number(formData.get("targetAmount"));
    if (title.length < 3) {
      setErrorMessage("Judul minimal 3 karakter.");
      setIsSubmitting(false);
      return;
    }

    if (description.length < 10) {
      setErrorMessage("Deskripsi minimal 10 karakter.");
      setIsSubmitting(false);
      return;
    }

    if (!Number.isFinite(targetAmount) || targetAmount < 100000) {
      setErrorMessage("Target minimal Rp 100.000.");
      setIsSubmitting(false);
      return;
    }

    try {
      const resolvedCoverImage = pendingCoverImage
        ? await uploadFileToR2(pendingCoverImage.file, "campaigns/covers")
        : coverImage.trim() || undefined;

      const response = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          coverImage: resolvedCoverImage ?? null,
          targetAmount,
          isActive: statusValue === "true",
          endDate: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : null,
          linkedArticleIds,
          linkedGalleryIds,
        }),
      });
      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Gagal memperbarui kampanye.");
      }

      if (pendingCoverImageRef.current?.previewUrl) {
        URL.revokeObjectURL(pendingCoverImageRef.current.previewUrl);
      }
      setPendingCoverImage(null);
      toast.success("Kampanye berhasil diperbarui.");
      router.push("/kampanye");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Gagal memperbarui kampanye.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete() {
    setErrorMessage("");
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "DELETE",
      });
      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Gagal menghapus kampanye.");
      }

      setIsDeleteDialogOpen(false);
      router.push("/kampanye");
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Gagal menghapus kampanye.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[26px] border border-slate-200 bg-card p-6 shadow-sm">
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      campaign.isActive
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {campaign.isActive ? "Kampanye Aktif" : "Kampanye Nonaktif"}
                  </span>

                </div>
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-950">
                    {campaign.title}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                    Kelola detail kampanye, target penggalangan, media pendukung, dan daftar
                    donasi yang sudah masuk dari satu halaman.
                  </p>
                </div>
              </div>
              <Button variant="outline" asChild className="rounded-xl bg-white">
                <Link href="/kampanye">Kembali ke Kampanye</Link>
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Terkumpul</p>
                <p className="mt-2 text-xl font-semibold text-emerald-700">
                  {formatCurrency(campaign.collectedAmount)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Target</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">
                  {formatCurrency(campaign.targetAmount)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Donasi Sukses</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">{campaign.donationCount}</p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Berakhir</p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {campaign.endDate ? formatDateTime(campaign.endDate) : "Tanpa batas waktu"}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Progress Penggalangan</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="text-xl font-semibold text-slate-900">{campaign.progress}%</p>
                <span className="text-sm font-medium text-slate-500">tercapai</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${campaign.progress}%` }}
                />
              </div>
            </div>
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      ) : null}

      <div className="grid gap-6">
        <div className="space-y-6">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <section className="rounded-[26px] border border-slate-200 bg-card p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-950">Informasi Utama</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Perbarui identitas kampanye dan materi visual yang tampil di halaman publik.
                </p>
              </div>
              <div className="mt-4 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
                <div>
                  <R2ImageUploadField
                    label="Cover Image"
                    value={coverImage}
                    folder="campaigns/covers"
                    deferUpload
                    onChange={handleCoverImageChange}
                    onPendingFileChange={handlePendingCoverImageChange}
                    description="Upload cover kampanye dengan drag & drop atau pilih file."
                    onError={setErrorMessage}
                  />
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium">Judul</label>
                    <input
                      name="title"
                      required
                      minLength={3}
                      defaultValue={campaign.title}
                      className="flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">Deskripsi</label>
                    <textarea
                      name="description"
                      required
                      minLength={10}
                      rows={8}
                      defaultValue={campaign.description}
                      className="flex w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-[26px] border border-slate-200 bg-card p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-950">Pengaturan</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Atur target dana, status kampanye, dan batas waktu penggalangan.
                </p>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">Target</label>
                  <input
                    type="number"
                    name="targetAmount"
                    required
                    min={100000}
                    defaultValue={Math.round(campaign.targetAmount)}
                    className="flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium">Tanggal Berakhir</label>
                  <DatePickerField value={endDate} onChange={setEndDate} />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium">Status</label>
                  <Select value={statusValue} onValueChange={setStatusValue}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Aktif</SelectItem>
                      <SelectItem value="false">Nonaktif</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </section>

            <section className="rounded-[26px] border border-slate-200 bg-card p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-950">Berita Tertaut</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pilih berita yang ingin ditampilkan sebagai update kampanye ini.
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-between rounded-xl">
                    {linkedArticleIds.length} berita dipilih
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="z-[240] w-[min(32rem,calc(100vw-2rem))] rounded-2xl border-emerald-100 p-2">
                  <DropdownMenuLabel className="px-2 text-emerald-950">Cari berita</DropdownMenuLabel>
                  <input
                    value={articleSearch}
                    onChange={(event) => setArticleSearch(event.target.value)}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                    placeholder="Ketik judul berita..."
                    className="mb-2 flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  />
                  <DropdownMenuSeparator className="bg-emerald-100" />
                  {articleOptions.length === 0 ? (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Belum ada berita yang tersedia.</p>
                  ) : filteredArticleOptions.length === 0 ? (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Berita tidak ditemukan.</p>
                  ) : (
                    filteredArticleOptions.map((article) => (
                      <DropdownMenuCheckboxItem
                        key={article.id}
                        indicatorPosition="right"
                        checked={linkedArticleIdSet.has(article.id)}
                        onCheckedChange={(checked) => {
                          setLinkedArticleIds((current) =>
                            checked ? [...current, article.id] : current.filter((id) => id !== article.id)
                          );
                        }}
                        onSelect={(event) => event.preventDefault()}
                        className="rounded-xl py-2.5 pr-8 pl-3 text-sm text-emerald-950"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{article.title}</span>
                          <span className="block text-xs text-muted-foreground">{formatDateTime(article.publishedAt)}</span>
                        </span>
                      </DropdownMenuCheckboxItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </section>

            <section className="rounded-[26px] border border-slate-200 bg-card p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-950">Galeri Tertaut</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pilih galeri yang ingin ditampilkan sebagai pendukung kampanye ini.
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-between rounded-xl">
                    {linkedGalleryIds.length} galeri dipilih
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="z-[240] w-[min(32rem,calc(100vw-2rem))] rounded-2xl border-emerald-100 p-2">
                  <DropdownMenuLabel className="px-2 text-emerald-950">Cari galeri</DropdownMenuLabel>
                  <input
                    value={gallerySearch}
                    onChange={(event) => setGallerySearch(event.target.value)}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                    placeholder="Ketik judul galeri..."
                    className="mb-2 flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  />
                  <DropdownMenuSeparator className="bg-emerald-100" />
                  {galleryOptions.length === 0 ? (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Belum ada galeri yang tersedia.</p>
                  ) : filteredGalleryOptions.length === 0 ? (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Galeri tidak ditemukan.</p>
                  ) : (
                    filteredGalleryOptions.map((gallery) => (
                      <DropdownMenuCheckboxItem
                        key={gallery.id}
                        indicatorPosition="right"
                        checked={linkedGalleryIdSet.has(gallery.id)}
                        onCheckedChange={(checked) => {
                          setLinkedGalleryIds((current) =>
                            checked ? [...current, gallery.id] : current.filter((id) => id !== gallery.id)
                          );
                        }}
                        onSelect={(event) => event.preventDefault()}
                        className="rounded-xl py-2.5 pr-8 pl-3 text-sm text-emerald-950"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{gallery.title}</span>
                          <span className="block text-xs text-muted-foreground">{gallery.imageCount} foto</span>
                        </span>
                      </DropdownMenuCheckboxItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </section>
            <div className="flex justify-between gap-3 rounded-[26px] border border-slate-200 bg-card p-5 shadow-sm">
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting}
                onClick={() => setIsDeleteDialogOpen(true)}
                className="flex-1 sm:flex-none"
              >
                {isDeleting ? "Menghapus..." : "Hapus Kampanye"}
              </Button>
              <Button type="submit" disabled={isSubmitting} className="min-w-0 flex-1 sm:min-w-48 sm:flex-none">
                {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        </div>

      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="max-w-md p-6">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus kampanye?</AlertDialogTitle>
            <AlertDialogDescription>
              Kampanye <span className="font-medium text-slate-900">{campaign.title}</span> akan
              dihapus. Donasi yang sudah terhubung akan dilepas dari kampanye ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {isDeleting ? "Menghapus..." : "Hapus Kampanye"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

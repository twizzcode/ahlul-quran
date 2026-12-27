import Link from "next/link";
import { revalidatePath } from "next/cache";
import { and, asc, count, eq, ilike, or } from "drizzle-orm";
import { PublicContentSearch } from "@/components/content/public-content-search";
import { UserRoleUpdateForm } from "@/components/dashboard/users/user-role-update-form";
import { getAdminRequestContext } from "@/lib/auth/admin-session";
import {
  canAssignUserRole,
  canManageTargetUserRole,
  canManageUserRoles,
  getAssignableUserRoles,
  ROLE_LABELS,
  USER_ROLE_OPTIONS,
  isKnownUserRole,
} from "@/lib/auth/user-roles";
import { db } from "@/src";
import { user } from "@/src/db/schema";

export const dynamic = "force-dynamic";

function formatJoinedDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value);
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getRoleBadgeClass(role: string) {
  switch (role) {
    case "DEVELOPER":
      return "bg-rose-100 text-rose-700";
    case "OWNER":
      return "bg-blue-100 text-blue-700";
    case "ADMIN":
      return "bg-amber-100 text-amber-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

async function updateUserRole(formData: FormData) {
  "use server";

  const context = await getAdminRequestContext();
  const actorId = context?.user.id;
  const actorRole = context?.user.role;

  if (!canManageUserRoles(actorRole)) {
    throw new Error("Anda tidak memiliki izin untuk mengubah role pengguna.");
  }

  const userId = String(formData.get("userId") ?? "").trim();
  const nextRole = String(formData.get("role") ?? "").trim();

  if (!userId || !isKnownUserRole(nextRole)) {
    throw new Error("Role pengguna tidak valid.");
  }

  if (actorId === userId) {
    throw new Error("Role akun sendiri tidak bisa diubah dari halaman ini.");
  }

  const targetUser = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: {
      id: true,
      role: true,
    },
  });

  if (!targetUser) {
    throw new Error("Pengguna tidak ditemukan.");
  }

  if (!canManageTargetUserRole(actorRole, targetUser.role)) {
    throw new Error("Anda tidak bisa mengubah role pengguna ini.");
  }

  if (!canAssignUserRole(actorRole, nextRole)) {
    throw new Error("Anda tidak memiliki izin untuk menetapkan role tersebut.");
  }

  await db.update(user).set({ role: nextRole as (typeof USER_ROLE_OPTIONS)[number] }).where(eq(user.id, userId));

  revalidatePath("/admin/pengguna");
}

const JAMAAH_PAGE_SIZE = 25;

export default async function DashboardPenggunaPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const currentPage = Math.max(1, Number(params.page) || 1);
  const offset = (currentPage - 1) * JAMAAH_PAGE_SIZE;
  const context = await getAdminRequestContext();
  const currentUser = context?.user;
  const canEditRoles = canManageUserRoles(currentUser?.role);
  const assignableRoles = getAssignableUserRoles(currentUser?.role);

  const jamaahWhere = q
    ? and(eq(user.role, "JAMAAH"), or(ilike(user.name, `%${q}%`), ilike(user.email, `%${q}%`)))
    : eq(user.role, "JAMAAH");

  const [adminUsers, filteredJamaahUsers, jamaahCountRows, roleCountRows] = await Promise.all([
    db.query.user.findMany({
      where: or(eq(user.role, "DEVELOPER"), eq(user.role, "OWNER"), eq(user.role, "ADMIN")),
      orderBy: [asc(user.role), asc(user.createdAt)],
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    }),
    db.query.user.findMany({
      where: jamaahWhere,
      orderBy: [asc(user.createdAt)],
      limit: JAMAAH_PAGE_SIZE,
      offset,
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    }),
    db.select({ value: count() }).from(user).where(jamaahWhere),
    db.select({ role: user.role, value: count() }).from(user).groupBy(user.role),
  ]);

  const roleCounts = Object.fromEntries(roleCountRows.map((item) => [item.role, item.value]));
  const jamaahTotal = jamaahCountRows[0]?.value ?? 0;
  const totalPages = Math.max(1, Math.ceil(jamaahTotal / JAMAAH_PAGE_SIZE));

  const stats = {
    total: roleCountRows.reduce((sum, item) => sum + item.value, 0),
    developer: roleCounts.DEVELOPER ?? 0,
    owner: roleCounts.OWNER ?? 0,
    admin: roleCounts.ADMIN ?? 0,
    jamaah: roleCounts.JAMAAH ?? 0,
  };
  const buildPageHref = (page: number) => {
    const nextParams = new URLSearchParams();
    if (q) nextParams.set("q", q);
    if (page > 1) nextParams.set("page", String(page));
    const nextQuery = nextParams.toString();
    return nextQuery ? `/pengguna?${nextQuery}` : "/pengguna";
  };

  return (
    <div className="space-y-6 pt-4 md:pt-6">
      <section className="overflow-hidden rounded-[28px] border border-emerald-100 bg-[linear-gradient(135deg,#f7fff9_0%,#ffffff_52%,#eef8f1_100%)] p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white">
              Manajemen Akses
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950">Pengguna</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Developer bisa mengatur semua role. Owner hanya bisa mengubah Admin dan Jamaah, sedangkan Admin bersifat view-only.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-rose-700 shadow-sm"><span className="h-2 w-2 rounded-full bg-rose-500" /> Developer</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-blue-700 shadow-sm"><span className="h-2 w-2 rounded-full bg-blue-500" /> Owner</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-amber-700 shadow-sm"><span className="h-2 w-2 rounded-full bg-amber-500" /> Admin</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-slate-700 shadow-sm"><span className="h-2 w-2 rounded-full bg-slate-400" /> Jamaah</span>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Pengguna" value={stats.total.toString()} />
        <StatCard label="Developer" value={stats.developer.toString()} />
        <StatCard label="Owner" value={stats.owner.toString()} />
        <StatCard label="Admin" value={stats.admin.toString()} />
        <StatCard label="Jamaah" value={stats.jamaah.toString()} />
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Tim Admin</h2>
          <p className="text-sm text-muted-foreground">
            Daftar akun dengan akses dashboard: Developer, Owner, dan Admin.
          </p>
        </div>

        <div className="overflow-hidden rounded-[26px] border border-slate-200 bg-card shadow-sm">
          <div className="border-b px-4 py-3 text-sm text-muted-foreground">
            {adminUsers.length} pengguna dengan akses dashboard
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="p-4 text-left font-medium">Nama</th>
                  <th className="p-4 text-left font-medium">Email</th>
                  <th className="p-4 text-left font-medium">Posisi</th>
                  <th className="p-4 text-left font-medium">Bergabung</th>
                  <th className="p-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {adminUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted-foreground">
                      Belum ada pengguna dengan akses dashboard.
                    </td>
                  </tr>
                ) : (
                  adminUsers.map((item) => (
                    <tr key={item.id} className="border-b transition-colors hover:bg-emerald-50/40 last:border-b-0">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800">
                            {getInitials(item.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{item.name}</p>
                            {currentUser?.id === item.id ? <p className="text-xs text-muted-foreground">Akun Anda</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-muted-foreground">{item.email}</td>
                      <td className="p-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getRoleBadgeClass(item.role)}`}>{ROLE_LABELS[item.role] || item.role}</span></td>
                      <td className="p-4 text-muted-foreground">{formatJoinedDate(item.createdAt)}</td>
                      <td className="p-4">
                        {canEditRoles && currentUser?.id !== item.id && canManageTargetUserRole(currentUser?.role, item.role) ? (
                          <UserRoleUpdateForm
                            action={updateUserRole}
                            currentRole={item.role}
                            userId={item.id}
                            roleOptions={assignableRoles}
                            roleLabels={ROLE_LABELS}
                          />
                        ) : canEditRoles && currentUser?.id === item.id ? (
                          <div className="text-right text-xs text-muted-foreground">Tidak bisa edit akun sendiri</div>
                        ) : canEditRoles ? (
                          <div className="text-right text-xs text-muted-foreground">Tidak bisa diubah oleh role Anda</div>
                        ) : (
                          <div className="text-right text-xs text-muted-foreground">View only</div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Jamaah</h2>
          <p className="text-sm text-muted-foreground">
            Pencarian di bawah ini khusus untuk pengguna dengan role Jamaah.
          </p>
        </div>

        <PublicContentSearch initialQuery={q} placeholder="Cari nama atau email jamaah..." />

        <div className="overflow-hidden rounded-[26px] border border-slate-200 bg-card shadow-sm">
        <div className="border-b px-4 py-3 text-sm text-muted-foreground">
          {q ? `Menampilkan ${filteredJamaahUsers.length} dari ${jamaahTotal} hasil pencarian jamaah untuk "${q}".` : `Menampilkan ${filteredJamaahUsers.length} dari ${jamaahTotal} pengguna Jamaah.`}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                <th className="p-4 text-left font-medium">Nama</th>
                <th className="p-4 text-left font-medium">Email</th>
                <th className="p-4 text-left font-medium">Posisi</th>
                <th className="p-4 text-left font-medium">Bergabung</th>
                <th className="p-4 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredJamaahUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">{q ? "Jamaah tidak ditemukan untuk pencarian ini." : "Belum ada pengguna dengan role Jamaah."}</td>
                </tr>
              ) : (
                filteredJamaahUsers.map((item) => (
                  <tr key={item.id} className="border-b transition-colors hover:bg-emerald-50/40 last:border-b-0">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800">
                          {getInitials(item.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{item.name}</p>
                          {currentUser?.id === item.id ? <p className="text-xs text-muted-foreground">Akun Anda</p> : null}
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">{item.email}</td>
                    <td className="p-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getRoleBadgeClass(item.role)}`}>{ROLE_LABELS[item.role] || item.role}</span></td>
                    <td className="p-4 text-muted-foreground">{formatJoinedDate(item.createdAt)}</td>
                    <td className="p-4">
                      {canEditRoles && currentUser?.id !== item.id && canManageTargetUserRole(currentUser?.role, item.role) ? (
                        <UserRoleUpdateForm
                          action={updateUserRole}
                          currentRole={item.role}
                          userId={item.id}
                          roleOptions={assignableRoles}
                          roleLabels={ROLE_LABELS}
                        />
                      ) : canEditRoles && currentUser?.id === item.id ? (
                        <div className="text-right text-xs text-muted-foreground">Tidak bisa edit akun sendiri</div>
                      ) : canEditRoles ? (
                        <div className="text-right text-xs text-muted-foreground">Tidak bisa diubah oleh role Anda</div>
                      ) : (
                        <div className="text-right text-xs text-muted-foreground">View only</div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 ? (
          <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground">
              Halaman {currentPage} dari {totalPages}
            </p>
            <div className="flex gap-2">
              <Link
                href={buildPageHref(Math.max(1, currentPage - 1))}
                aria-disabled={currentPage === 1}
                className={
                  currentPage === 1
                    ? "pointer-events-none rounded-xl border px-3 py-2 text-muted-foreground opacity-50"
                    : "rounded-xl border px-3 py-2 transition hover:bg-emerald-50"
                }
              >
                Sebelumnya
              </Link>
              <Link
                href={buildPageHref(Math.min(totalPages, currentPage + 1))}
                aria-disabled={currentPage === totalPages}
                className={
                  currentPage === totalPages
                    ? "pointer-events-none rounded-xl border px-3 py-2 text-muted-foreground opacity-50"
                    : "rounded-xl border px-3 py-2 transition hover:bg-emerald-50"
                }
              >
                Berikutnya
              </Link>
            </div>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[22px] border border-emerald-100 bg-card p-5 shadow-sm transition-colors hover:bg-emerald-50/40">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-800">{value}</p>
    </div>
  );
}

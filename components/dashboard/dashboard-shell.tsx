"use client";

import type { ReactNode } from "react";
import { DashboardProvider } from "@/components/dashboard/dashboard-provider";
import { AppSidebar } from "@/components/dashboard/navigation/app-sidebar";
import Image from "next/image";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export function DashboardShell({
  defaultOpen,
  initialUser,
  publicUrl,
  children,
}: {
  defaultOpen: boolean;
  initialUser: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
    role: string;
  };
  publicUrl: string;
  children: ReactNode;
}) {
  return (
    <DashboardProvider initialUser={initialUser}>
      <SidebarProvider
        defaultOpen={defaultOpen}
        className="admin-theme bg-[#f6f8f6]"
      >
        <AppSidebar publicUrl={publicUrl} />
        <SidebarInset className="bg-[#f6f8f6]">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-emerald-950/10 bg-white/90 px-4 backdrop-blur md:hidden">
            <Image
              src="/logo.webp"
              alt="Logo Masjid"
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
            <div className="grid text-sm leading-tight">
              <span className="font-semibold text-emerald-950">Admin Masjid</span>
              <span className="text-xs text-emerald-950/60">Panel Dashboard</span>
            </div>
            <SidebarTrigger className="ml-auto text-emerald-950" />
          </header>
          <main className="flex-1 px-4 py-4 md:px-6 md:py-6">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </DashboardProvider>
  );
}

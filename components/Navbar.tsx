'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/types/chat';
import type { AccessMode } from '@/types/knowledge';

interface NavbarProps {
  initialUser: SessionUser;
  allowedModes: AccessMode[];
  internalModeEnabled: boolean;
}

export function Navbar({ initialUser }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { href: '/', label: 'Chatbot', icon: MessageSquareText },
    { href: '/dashboard', label: 'Knowledge Base', icon: BookOpen },
    { href: '/processing', label: 'Status Pemrosesan', icon: Activity },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.refresh();
      if (pathname === '/processing') {
        router.push('/');
      }
    } finally {
      setLoggingOut(false);
      setMobileOpen(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 bg-[#0b2447] text-white shadow-md border-b border-[#19376d]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="h-9 w-9 rounded-lg bg-[#19376d] border border-blue-400/30 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-blue-200" />
            </div>
            <div className="leading-tight">
              <div className="font-semibold tracking-tight text-sm sm:text-base">
                BKPSDM Smart Assistant
              </div>
              <div className="text-[11px] text-blue-200/80 hidden sm:block">
                Dukungan ASN &amp; Informasi Pelayanan Publik
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#19376d] text-white shadow-inner'
                      : 'text-blue-100 hover:bg-[#13345b] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full bg-[#13345b] border border-blue-400/25 px-3 py-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              <span className="text-blue-100">{initialUser.displayName}</span>
              <span className="ml-1 rounded bg-[#071936] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-blue-200">
                {initialUser.role}
              </span>
            </div>

            {initialUser.authenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300/30 bg-[#13345b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#19376d] transition-colors disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? 'Keluar...' : 'Keluar'}</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#0b2447] px-3 py-1.5 text-xs font-semibold hover:bg-blue-50 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk ASN / Admin</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center rounded-lg p-2 text-blue-100 hover:bg-[#13345b]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#19376d] bg-[#091e3c] px-4 py-3 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
                  active
                    ? 'bg-[#19376d] text-white'
                    : 'text-blue-100 hover:bg-[#13345b]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-2 border-t border-[#19376d] flex items-center justify-between gap-2">
            <span className="text-xs text-blue-200">
              {initialUser.displayName} ({initialUser.role})
            </span>
            {initialUser.authenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#19376d] px-3 py-1.5 text-xs font-medium text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#0b2447] px-3 py-1.5 text-xs font-semibold"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView } from '../types';

interface NavbarProps {
  currentView: AppView;
  isAdminLoggedIn: boolean;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Navbar({ currentView, isAdminLoggedIn, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  const navItemClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b ${
      active
        ? 'text-[#F3D066] border-[#D4AF37]'
        : 'text-slate-200 border-transparent hover:text-[#F3D066] hover:border-[#D4AF37]/60'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#0A192F]/98 backdrop-blur-sm border-b border-[#D4AF37]/30 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="font-serif-brand text-base sm:text-lg font-bold tracking-wide text-white whitespace-nowrap shrink-0 hover:text-[#F3D066] transition-colors"
        >
          Community Hall Booking
        </button>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          <button
            type="button"
            onClick={() => handleLink('home', 'halls-section')}
            className={navItemClass(currentView === 'home' || currentView === 'hall-detail')}
          >
            Halls
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'availability-section')}
            className={navItemClass(false)}
          >
            Availability
          </button>
          <button
            type="button"
            onClick={() => handleLink('my-bookings')}
            className={navItemClass(currentView === 'my-bookings' || currentView === 'confirmation')}
          >
            My Bookings
          </button>
          <button
            type="button"
            onClick={() => handleLink(isAdminLoggedIn ? 'admin' : 'admin-login')}
            className={navItemClass(currentView === 'admin' || currentView === 'admin-login')}
          >
            {isAdminLoggedIn ? 'Admin Panel' : 'Admin'}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('book')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold gold-btn rounded-md transition-all whitespace-nowrap shrink-0"
          >
            Book a Hall
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#234269] text-slate-200 hover:bg-[#183153]"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#234269] bg-[#0F233E] px-4 py-3 space-y-1">
          <button
            type="button"
            onClick={() => handleLink('home', 'halls-section')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#183153] rounded-md"
          >
            Halls
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'availability-section')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#183153] rounded-md"
          >
            Availability
          </button>
          <button
            type="button"
            onClick={() => handleLink('my-bookings')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#183153] rounded-md"
          >
            My Bookings
          </button>
          <button
            type="button"
            onClick={() => handleLink(isAdminLoggedIn ? 'admin' : 'admin-login')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#183153] rounded-md"
          >
            {isAdminLoggedIn ? 'Admin Panel' : 'Admin'}
          </button>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleLink('book')}
              className="w-full px-4 py-2.5 text-sm font-semibold gold-btn rounded-md"
            >
              Book a Hall
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

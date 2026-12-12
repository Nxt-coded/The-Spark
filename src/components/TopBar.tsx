import { useState } from 'react';
import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';

export type AppView = 'directory' | 'register' | 'summary' | 'schools' | 'admin';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isAdmin: boolean;
  isAuthenticated: boolean;
  isEditing?: boolean;
  signingIn?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const ADMIN_NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'directory', label: 'Directory' },
  { id: 'register', label: 'Register Student' },
  { id: 'summary', label: 'Score Summary' },
  { id: 'schools', label: 'Schools' },
  { id: 'admin', label: 'Admin Area' },
];

const PUBLIC_NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'directory', label: 'Directory' },
  { id: 'summary', label: 'Score Summary' },
  { id: 'schools', label: 'Schools' },
];

export function TopBar({
  activeView,
  onNavigate,
  isAdmin,
  isAuthenticated,
  isEditing = false,
  signingIn = false,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = isAdmin ? ADMIN_NAV_ITEMS : PUBLIC_NAV_ITEMS;

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  const renderPrimaryAction = () => {
    if (isAdmin) {
      const label = activeView === 'register' ? 'View Directory' : 'Register Student';
      return (
        <button
          type="button"
          onClick={() => handleNavClick(activeView === 'register' ? 'directory' : 'register')}
          className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        >
          {label}
        </button>
      );
    }

    if (!isAuthenticated) {
      return (
        <button
          type="button"
          onClick={onSignIn}
          disabled={signingIn}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        >
          <ShieldCheck className="w-4 h-4" />
          {signingIn ? 'Signing in...' : 'Admin Sign in'}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onSignOut}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        Sign out
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Brand mark & wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('directory')}
          className="inline-flex items-center gap-2 text-base sm:text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          <img src="/favicon.svg" alt="" aria-hidden="true" className="w-7 h-7 rounded-md shrink-0" />
          The Spark
        </button>

        {/* Zone 2: Role-scoped single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            const label = item.id === 'register' && isEditing ? 'Edit Student' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {renderPrimaryAction()}

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            const label = item.id === 'register' && isEditing ? 'Edit Student' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}

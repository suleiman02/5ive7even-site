import {Instagram, Mail, MessageCircle, Moon, Sun} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {BrandLogo} from './BrandLogo';

export function Footer() {
  const {settings, theme, toggleTheme} = useStore();

  return (
    <footer className="pb-28 md:pb-12 pt-10 sm:pt-12 bg-[#FAF9F7] dark:bg-[#0A0A0B]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Summary */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="w-8 h-8 rounded-lg p-0.5" alt="5ive7even" />
              <span className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                {settings.business_name}
              </span>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
              {settings.tagline}. Freshly fried golden fries, sweet yam, and signature dips delivered across {settings.service_areas}.
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Hours: {settings.opening_hours}
            </p>
          </div>

          {/* Direct Contact */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Contact & Social
            </h3>
            <ul className="space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300">
              <li>
                <a
                  href={`https://wa.me/${settings.whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-amber-500 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-500" />
                  <span className="font-mono text-xs">+{settings.whatsapp}</span>
                </a>
              </li>
              <li>
                <a
                  href={`https://instagram.com/${settings.instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-amber-500 transition-colors"
                >
                  <Instagram className="w-4 h-4 text-amber-500" />
                  <span>@{settings.instagram}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${settings.email}`}
                  className="inline-flex items-center gap-2 hover:text-amber-500 transition-colors"
                >
                  <Mail className="w-4 h-4 text-zinc-400" />
                  <span>{settings.email}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Display Preferences */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Display
            </h3>
            <div className="flex flex-col gap-2.5 items-start">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl text-xs font-medium bg-white dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:border-amber-500/40 transition-colors"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Switch to Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-zinc-700" />
                    <span>Switch to Dark Mode</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <p>© {new Date().getFullYear()} {settings.business_name}. All rights reserved.</p>
          <p>Freshly prepared daily in Abuja.</p>
        </div>
      </div>
    </footer>
  );
}

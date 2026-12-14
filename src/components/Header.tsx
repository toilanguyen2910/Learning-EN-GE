import type { User } from 'firebase/auth';
import type { ExplanationLang, StudioTab } from '../types';

interface HeaderProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  explanationLang: ExplanationLang;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_LABELS: Record<ExplanationLang, Array<{ id: StudioTab; label: string }>> = {
  vi: [
    { id: 'courses', label: 'Lộ trình' },
    { id: 'dialogues', label: 'Hội thoại' },
    { id: 'grammar', label: 'Ngữ pháp' },
    { id: 'flashcards', label: 'Flashcards' },
    { id: 'speak', label: 'Luyện nói & AI' },
  ],
  en: [
    { id: 'courses', label: 'Courses' },
    { id: 'dialogues', label: 'Dialogues' },
    { id: 'grammar', label: 'Grammar Lab' },
    { id: 'flashcards', label: 'Flashcards' },
    { id: 'speak', label: 'Speak & AI' },
  ],
  de: [
    { id: 'courses', label: 'Lernpfad' },
    { id: 'dialogues', label: 'Dialoge' },
    { id: 'grammar', label: 'Grammatik' },
    { id: 'flashcards', label: 'Karteikarten' },
    { id: 'speak', label: 'Sprechen & KI' },
  ],
};

const AUTH_COPY: Record<ExplanationLang, { signIn: string; signOut: string; loading: string }> = {
  vi: { signIn: 'Đăng nhập', signOut: 'Đăng xuất', loading: 'Đang tải…' },
  en: { signIn: 'Sign In', signOut: 'Sign Out', loading: 'Loading…' },
  de: { signIn: 'Anmelden', signOut: 'Abmelden', loading: 'Lädt…' },
};

export function Header({
  activeTab,
  onSelectTab,
  explanationLang,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const navItems = NAV_LABELS[explanationLang];
  const authText = AUTH_COPY[explanationLang];

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border-b border-[#E2E7EE] dark:border-[#1E293B] transition-colors duration-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#studio-top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('courses');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-lg font-bold tracking-tight text-[#111827] dark:text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA] rounded"
        >
          Brücke &amp; Bridge
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary studio sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA] rounded ${
                  isActive
                    ? 'text-[#111827] dark:text-[#F8FAFC] font-semibold'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#0F172A] dark:bg-[#F8FAFC]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={`${authText.signOut} ${user.displayName || ''}`.trim()}
              className="px-4 py-2 text-sm font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 max-w-[180px] truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
            >
              {authText.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-60 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
            >
              {authLoading ? authText.loading : authText.signIn}
            </button>
          )}
        </div>
      </div>

      {/* Compact single-row mobile tab strip */}
      <nav
        aria-label="Mobile studio sections"
        className="flex md:hidden items-center gap-1 overflow-x-auto px-3 pb-2 pt-0.5 border-t border-[#F1F5F9] dark:border-[#1E293B] bg-white dark:bg-[#0F172A]"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}


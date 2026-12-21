import { type User } from "firebase/auth";
import { LogIn, LogOut, UserCog } from "lucide-react";
import { type AdminTier } from "../../lib/firestore-service";
import { type NavTab } from "./types";

type TopBarProps = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  visitQuestionCount: number;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  adminTier: AdminTier;
  isHospitalStaff: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAccountPrivacy: () => void;
};

export function TopBar({
  activeTab,
  onSelectTab,
  visitQuestionCount,
  user,
  authReady,
  signingIn,
  adminTier,
  isHospitalStaff,
  onSignIn,
  onSignOut,
  onOpenAccountPrivacy,
}: TopBarProps) {
  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: "companion", label: "Companion" },
    {
      id: "visit-prep",
      label: visitQuestionCount > 0 ? `Visit prep (${visitQuestionCount})` : "Visit prep",
    },
    { id: "library", label: "Library" },
    { id: "hospital", label: "Hospital" },
    { id: "admin", label: "Admin" },
  ];

  const roleHint =
    adminTier === "primary"
      ? "Primary Admin"
      : adminTier === "secondary"
        ? "Secondary Admin"
        : isHospitalStaff
          ? "Hospital"
          : null;

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:flex-nowrap lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-primary whitespace-nowrap shrink-0"
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <path d="M12 2l2.4 6.9L21 12l-6.6 3.1L12 22l-2.4-6.9L3 12l6.6-3.1L12 2z" />
          </svg>
          <span>Northstar</span>
        </a>

        {/* Zone 2: Concise navigation */}
        <nav
          aria-label="Primary workspace navigation"
          className="order-3 flex w-full flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2.5 lg:order-2 lg:w-auto lg:gap-6 lg:border-t-0 lg:pt-0"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={
                  "min-h-10 border-b-2 px-0.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors sm:min-h-11 sm:py-2 sm:text-sm " +
                  (active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground")
                }
              >
                <span className="tabular-nums">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary account action */}
        <div className="order-2 flex items-center gap-3 shrink-0 lg:order-3">
          {!authReady ? (
            <span className="text-sm text-muted-foreground whitespace-nowrap">Loading…</span>
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenAccountPrivacy}
                aria-label="Account and data privacy"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-secondary"
              >
                <UserCog aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                <span className="hidden max-w-44 truncate sm:inline">
                  {user.displayName || user.email}
                  {roleHint ? ` · ${roleHint}` : ""}
                </span>
                <span className="sm:hidden">Account</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-secondary"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <LogIn aria-hidden="true" className="h-4 w-4" />
              <span>{signingIn ? "Signing in…" : "Sign in with Google"}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

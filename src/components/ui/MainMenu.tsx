import {
  ArrowDownRight,
  ArrowRight,
  Car,
  Compass,
  Heart,
  LogOut,
  MapPin,
  Play,
  Settings,
  ShoppingBag,
  Sun,
  User,
  Users,
} from 'lucide-react';
import type { PrivateAccount, PublicProfile, TimeOfDay } from '../../types/game';

export type MenuModalTab =
  | null
  | 'customize'
  | 'social'
  | 'dating'
  | 'garage'
  | 'marketplace'
  | 'settings';

interface MainMenuProps {
  profile: PublicProfile;
  account: PrivateAccount;
  onlineCount: number;
  timeOfDay: TimeOfDay;
  onChangeTimeOfDay: (t: TimeOfDay) => void;
  onStartPlaying: () => void;
  onOpenSection: (tab: MenuModalTab) => void;
  onSignOut: () => void;
}

export function MainMenu({
  profile,
  account,
  onlineCount,
  timeOfDay,
  onChangeTimeOfDay,
  onStartPlaying,
  onOpenSection,
  onSignOut,
}: MainMenuProps) {
  const navItems: Array<{
    id: Exclude<MenuModalTab, null>;
    label: string;
    detail: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { id: 'customize', label: 'Character', detail: 'Make it yours', icon: <User />, accent: 'text-cyan-200' },
    { id: 'social', label: 'Social', detail: 'Find your people', icon: <Users />, accent: 'text-sky-200' },
    { id: 'dating', label: 'Experiences', detail: 'Make a night of it', icon: <Heart />, accent: 'text-rose-200' },
    { id: 'garage', label: 'Garage', detail: 'Pick your ride', icon: <Car />, accent: 'text-amber-200' },
    { id: 'marketplace', label: 'Style & living', detail: 'Browse the city', icon: <ShoppingBag />, accent: 'text-emerald-200' },
    { id: 'settings', label: 'Settings', detail: 'Tune your world', icon: <Settings />, accent: 'text-violet-200' },
  ];

  return (
    <main className="fixed inset-0 z-20 overflow-y-auto p-4 sm:p-6 lg:p-8 pointer-events-none">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_22%_48%,rgba(7,12,24,0.12),rgba(7,12,24,0.78)_70%),linear-gradient(90deg,rgba(5,8,18,0.76),transparent_78%),linear-gradient(0deg,rgba(5,8,18,0.84),transparent_42%)] pointer-events-none" />
      <div className="fixed inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(255,255,255,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:linear-gradient(90deg,black,transparent_80%)] pointer-events-none" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-2rem)] max-w-[1500px] flex-col justify-between sm:min-h-[calc(100dvh-3rem)] lg:min-h-[calc(100dvh-4rem)]">
        <header className="flex items-center justify-between gap-4 pointer-events-auto">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-100/25 bg-cyan-300/10 text-cyan-100 shadow-[0_0_30px_rgba(34,211,238,0.18)]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-lg font-bold tracking-[0.16em] text-white">VICEVERSE</p>
              <p className="text-[10px] font-semibold tracking-[0.24em] text-slate-300/75">A BAY AFTER DARK</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1 rounded-xl border border-white/10 bg-slate-950/45 p-1 backdrop-blur-xl sm:flex">
              <span className="px-2 text-slate-400"><Sun className="h-3.5 w-3.5" /></span>
              {(['sunrise', 'day', 'sunset', 'night'] as TimeOfDay[]).map((tod) => (
                <button
                  key={tod}
                  onClick={() => onChangeTimeOfDay(tod)}
                  aria-pressed={timeOfDay === tod}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] capitalize transition-colors cursor-pointer ${
                    timeOfDay === tod
                      ? 'bg-white/15 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {tod}
                </button>
              ))}
            </div>
            <button
              onClick={onSignOut}
              title="Sign out"
              className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-slate-950/45 px-3 text-xs text-slate-300 backdrop-blur-xl transition hover:border-white/25 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <section className="grid flex-1 items-center gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_430px] lg:gap-16 lg:py-5">
          <div className="max-w-3xl pointer-events-auto">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-200 backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
              </span>
              Open world · {onlineCount.toLocaleString()} in the bay
            </div>

            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.28em] text-cyan-100/80">
              <MapPin className="h-3.5 w-3.5" />
              {profile.district} · Vice City Bay
            </p>
            <h1 className="font-display text-5xl font-bold leading-[0.94] tracking-tight text-white sm:text-6xl lg:text-7xl xl:text-8xl">
              YOUR NIGHT.
              <br />
              <span className="bg-gradient-to-r from-cyan-100 via-white to-rose-200 bg-clip-text text-transparent">
                YOUR CITY.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-6 text-slate-200/80 sm:text-base sm:leading-7">
              Cruise the coast, find your people, and make the evening your own. The lights are on.
            </p>

            <button
              onClick={onStartPlaying}
              className="group mt-7 flex w-full max-w-[360px] items-center justify-between rounded-2xl border border-cyan-100/50 bg-gradient-to-r from-cyan-200 via-cyan-300 to-teal-200 px-5 py-4 text-left text-slate-950 shadow-[0_12px_50px_rgba(34,211,238,0.2)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_60px_rgba(34,211,238,0.32)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/10">
                  <Play className="h-4 w-4 fill-current" />
                </span>
                <span>
                  <span className="block font-display text-base font-bold tracking-wide">ENTER THE CITY</span>
                  <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-800/70">Continue your story</span>
                </span>
              </span>
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[11px] text-slate-200/70">
              <span><kbd className="mr-1.5 rounded border border-white/20 bg-slate-950/40 px-1.5 py-1 font-mono text-[10px] text-white">WASD</kbd>Move</span>
              <span><kbd className="mr-1.5 rounded border border-white/20 bg-slate-950/40 px-1.5 py-1 font-mono text-[10px] text-white">SHIFT</kbd>Sprint</span>
              <span><kbd className="mr-1.5 rounded border border-white/20 bg-slate-950/40 px-1.5 py-1 font-mono text-[10px] text-white">F</kbd>Drive</span>
              <span><kbd className="mr-1.5 rounded border border-white/20 bg-slate-950/40 px-1.5 py-1 font-mono text-[10px] text-white">M</kbd>Map</span>
            </div>
          </div>

          <aside className="pointer-events-auto rounded-[24px] border border-white/15 bg-[#080d18]/75 p-4 shadow-[0_25px_100px_rgba(0,0,0,0.42)] backdrop-blur-2xl sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-100/20 bg-gradient-to-br from-cyan-200/20 to-fuchsia-300/20 font-display text-sm font-bold text-white">
                  {profile.username.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{profile.username}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Welcome back to the bay</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono-tabular text-sm font-semibold text-amber-200">{account.viceCoins.toLocaleString()}</p>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">ViceCoins</p>
              </div>
            </div>

            <div className="mb-3 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Make a move</p>
              <p className="text-[10px] text-slate-500">Your city, your rules</p>
            </div>
            <nav className="grid grid-cols-2 gap-2">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onOpenSection(item.id)}
                  className="group flex min-h-[72px] items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3 text-left transition hover:border-white/20 hover:bg-white/[0.08] cursor-pointer"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] ${item.accent}`}>
                    <span className="[&>svg]:h-4 [&>svg]:w-4">{item.icon}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-slate-100">{item.label}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.detail}</span>
                  </span>
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-slate-600 transition group-hover:text-white" />
                </button>
              ))}
            </nav>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/[0.08] bg-black/20 px-3 py-2.5 sm:hidden">
              <span className="flex items-center gap-2 text-[11px] text-slate-400"><Sun className="h-3.5 w-3.5" />Time of day</span>
              <div className="flex gap-1">
                {(['sunrise', 'day', 'sunset', 'night'] as TimeOfDay[]).map((tod) => (
                  <button
                    key={tod}
                    onClick={() => onChangeTimeOfDay(tod)}
                    aria-label={`Set ${tod}`}
                    aria-pressed={timeOfDay === tod}
                    className={`h-7 rounded-lg px-2 text-[10px] capitalize cursor-pointer ${
                      timeOfDay === tod ? 'bg-white/15 text-white' : 'text-slate-500 hover:text-white'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </section>

        <footer className="flex items-center justify-between gap-4 border-t border-white/10 pt-4 text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400/80">
          <span className="hidden sm:block">Explore · Connect · Take the long way home</span>
          <span className="ml-auto flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Vice City Bay is live</span>
        </footer>
      </div>
    </main>
  );
}

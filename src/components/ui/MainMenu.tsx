import {
  Car,
  Heart,
  LogOut,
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
  const navItems: Array<{ id: MenuModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'customize', label: 'Customize Character', icon: <User className="w-4 h-4" /> },
    { id: 'social', label: 'Social Hub', icon: <Users className="w-4 h-4" /> },
    { id: 'dating', label: 'Dating', icon: <Heart className="w-4 h-4" /> },
    { id: 'garage', label: 'Garage', icon: <Car className="w-4 h-4" /> },
    { id: 'marketplace', label: 'Marketplace', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Left gradient scrim for readability without obstructing city skyline */}
      <div className="fixed inset-y-0 left-0 w-full md:w-[520px] bg-gradient-to-r from-[#070913]/92 via-[#070913]/70 to-transparent pointer-events-none" />

      {/* Top Row */}
      <div className="relative z-10 flex items-center justify-between pointer-events-auto">
        <div>
          <p className="text-xs font-medium tracking-widest text-cyan-300">VICE CITY BAY · 18+</p>
          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-white mt-1">
            VICEVERSE
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-950/85 border border-white/10 text-xs text-slate-300">
            <Sun className="w-3.5 h-3.5 text-amber-300" />
            {(['sunrise', 'day', 'sunset', 'night'] as TimeOfDay[]).map((tod) => (
              <button
                key={tod}
                onClick={() => onChangeTimeOfDay(tod)}
                className={`px-2 py-1 rounded capitalize transition-colors cursor-pointer ${
                  timeOfDay === tod
                    ? 'bg-cyan-400/20 text-cyan-200 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tod}
              </button>
            ))}
          </div>

          <button
            onClick={onSignOut}
            title="Sign Out"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950/85 border border-white/10 text-xs text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Main Left Menu Stack */}
      <div className="relative z-10 max-w-sm w-full my-auto pointer-events-auto space-y-5">
        <div className="rounded-xl bg-slate-950/80 border border-white/10 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">{profile.username}</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {profile.district} · <span className="font-mono-tabular text-cyan-300">{account.viceCoins.toLocaleString()} VC</span>
              </p>
            </div>
            <div className="text-right text-xs text-slate-400">
              <span className="font-mono-tabular text-slate-200">{onlineCount}</span> Players Online
            </div>
          </div>
        </div>

        <button
          onClick={onStartPlaying}
          className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2.5 shadow-lg hover:brightness-110 transition-all cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>Start Playing</span>
        </button>

        <nav className="grid grid-cols-1 gap-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onOpenSection(item.id)}
              className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-sm font-medium text-slate-200 hover:bg-slate-900 hover:border-cyan-400/40 hover:text-white transition-colors text-left cursor-pointer"
            >
              <span className="text-cyan-300">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Subtle Bottom Controls Hint */}
      <div className="relative z-10 text-xs text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1 pointer-events-auto">
        <span>WASD Move</span>
        <span>·</span>
        <span>Drag Mouse Camera</span>
        <span>·</span>
        <span>Shift Sprint</span>
        <span>·</span>
        <span>F Enter/Exit Vehicle</span>
        <span>·</span>
        <span>E Interact</span>
        <span>·</span>
        <span>M Map</span>
      </div>
    </div>
  );
}

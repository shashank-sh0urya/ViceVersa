import { useEffect, useRef, useState } from 'react';
import {
  Car,
  ChevronDown,
  ChevronUp,
  Heart,
  Map as MapIcon,
  Menu,
  MessageCircle,
  Settings,
  ShoppingBag,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DISTRICTS, VENUES } from '../../shared/worldData';
import type { LocalPlayerTelemetry } from '../3d/PlayerAndCamera';
import type {
  ActiveDateSession,
  PrivateAccount,
  PublicProfile,
  RemotePlayerState,
  SocialRequest,
} from '../../types/game';

interface GameHUDProps {
  profile: PublicProfile;
  account: PrivateAccount;
  telemetry: LocalPlayerTelemetry;
  remotePlayers: RemotePlayerState[];
  pendingRequests: SocialRequest[];
  activeDate: ActiveDateSession | null;
  wsConnected: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onTriggerEmote: (emote: string) => void;
  onOpenNearbyPlayer: (uid: string) => void;
  onOpenModal: (modal: 'social' | 'dating' | 'garage' | 'marketplace' | 'settings' | 'map' | 'customize') => void;
  onOpenMainMenu: () => void;
  onRespondRequest: (req: SocialRequest, decision: 'accepted' | 'declined') => Promise<void>;
  onOpenChatWith: (uid: string, name: string) => void;
  onDateMoment: (moment: string) => void;
  onEndDate: () => void;
  onSpawnVehicle: () => void;
}

export function GameHUD({
  profile,
  account,
  telemetry,
  remotePlayers,
  pendingRequests,
  activeDate,
  wsConnected,
  isMuted,
  onToggleMute,
  onTriggerEmote,
  onOpenNearbyPlayer,
  onOpenModal,
  onOpenMainMenu,
  onRespondRequest,
  onOpenChatWith,
  onDateMoment,
  onEndDate,
  onSpawnVehicle,
}: GameHUDProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showNearbyDrawer, setShowNearbyDrawer] = useState(false);
  const [visitedDistricts, setVisitedDistricts] = useState(() => new Set([telemetry.district]));
  const [visitedVenueIds, setVisitedVenueIds] = useState(() => new Set<string>());
  const [cruiseDistance, setCruiseDistance] = useState(0);
  const previousVehiclePosition = useRef<{ x: number; z: number } | null>(null);

  useEffect(() => {
    setVisitedDistricts((districts) => {
      if (districts.has(telemetry.district)) return districts;
      return new Set(districts).add(telemetry.district);
    });

    const nearVenueId = telemetry.nearVenueId;
    if (nearVenueId) {
      setVisitedVenueIds((venues) => {
        if (venues.has(nearVenueId)) return venues;
        return new Set(venues).add(nearVenueId);
      });
    }

    if (!telemetry.inVehicleId) {
      previousVehiclePosition.current = null;
      return;
    }

    const previousPosition = previousVehiclePosition.current;
    if (previousPosition) {
      const distance = Math.hypot(
        telemetry.x - previousPosition.x,
        telemetry.z - previousPosition.z,
      );
      if (distance > 0) setCruiseDistance((total) => total + distance);
    }
    previousVehiclePosition.current = { x: telemetry.x, z: telemetry.z };
  }, [
    telemetry.district,
    telemetry.inVehicleId,
    telemetry.nearVenueId,
    telemetry.x,
    telemetry.z,
  ]);

  const nearPlayer = telemetry.nearPlayerUid
    ? remotePlayers.find((p) => p.uid === telemetry.nearPlayerUid) || null
    : null;
  const nearVenue = telemetry.nearVenueId
    ? VENUES.find((v) => v.id === telemetry.nearVenueId) || null
    : null;

  const toMapPct = (v: number) => ((v + 200) / 400) * 100;
  const objectives = [
    { label: 'Explore 3 districts', value: `${Math.min(visitedDistricts.size, 3)}/3`, complete: visitedDistricts.size >= 3 },
    { label: 'Discover a venue', value: `${Math.min(visitedVenueIds.size, 1)}/1`, complete: visitedVenueIds.size >= 1 },
    { label: 'Cruise 100 metres', value: `${Math.min(Math.floor(cruiseDistance), 100)}m`, complete: cruiseDistance >= 100 },
  ];
  const nextObjective = objectives.find((objective) => !objective.complete);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Top-Left Player Profile & Social Status */}
      <div className="pointer-events-auto fixed top-4 left-4 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#090d1a]/88 border border-white/10 shadow-lg">
        <button
          onClick={() => onOpenModal('customize')}
          className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center text-slate-950 font-display font-bold text-sm cursor-pointer"
          title="Customize Character"
        >
          {profile.username.slice(0, 2).toUpperCase()}
        </button>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">{profile.username}</span>
            <span className="text-[11px] text-cyan-300">
              {wsConnected ? 'Online' : 'Reconnecting'}
            </span>
          </div>
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span>{telemetry.district}</span>
            <span>·</span>
            <span className="font-mono-tabular text-amber-300">
              {account.viceCoins.toLocaleString()} VC
            </span>
          </div>
        </div>
      </div>

      {/* Top-Right Compact Mini-Map & Nearby Counter */}
      <div className="pointer-events-auto fixed top-4 right-4 flex flex-col items-end gap-2">
        <div
          onClick={() => onOpenModal('map')}
          title="Open Full Map (M)"
          className="relative w-32 h-32 rounded-xl bg-[#0a2239]/92 border border-cyan-400/30 overflow-hidden cursor-pointer shadow-lg"
        >
          <div
            className="absolute bg-[#161e2e]"
            style={{ left: '10%', top: '3%', width: '70%', height: '94%' }}
          />
          {DISTRICTS.map((d) => (
            <div
              key={d.id}
              style={{
                left: `${toMapPct(d.center[0])}%`,
                top: `${toMapPct(d.center[2])}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/30"
            />
          ))}
          {remotePlayers.map((rp) => (
            <div
              key={rp.uid}
              style={{
                left: `${toMapPct(rp.x)}%`,
                top: `${toMapPct(rp.z)}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-fuchsia-400"
            />
          ))}
          <div
            style={{
              left: `${toMapPct(telemetry.x)}%`,
              top: `${toMapPct(telemetry.z)}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-cyan-300 border border-slate-950"
          />
          <span className="absolute bottom-1 right-1.5 text-[10px] font-mono-tabular text-slate-300">
            M · Map
          </span>
        </div>

        <button
          onClick={() => setShowNearbyDrawer((s) => !s)}
          className="px-3 py-1.5 rounded-lg bg-[#090d1a]/88 border border-white/10 text-xs text-slate-200 hover:border-cyan-400/40 flex items-center gap-2 cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 text-cyan-300" />
          <span className="font-mono-tabular">{remotePlayers.length}</span>
          <span>Players Online</span>
        </button>

        {showNearbyDrawer && (
          <div className="w-64 rounded-xl bg-[#090d1a]/95 border border-white/15 p-3 space-y-2 shadow-xl">
            <p className="text-xs font-semibold text-slate-300">Real Players in Session</p>
            {remotePlayers.length === 0 ? (
              <p className="text-xs text-slate-400">
                No other authenticated players in this session yet. Share the link to meet friends!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {remotePlayers.map((rp) => (
                  <button
                    key={rp.uid}
                    onClick={() => {
                      onOpenNearbyPlayer(rp.uid);
                      setShowNearbyDrawer(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-left text-xs cursor-pointer"
                  >
                    <span className="font-medium text-white truncate">{rp.username}</span>
                    <span className="text-[11px] text-cyan-300 shrink-0">{rp.district}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Incoming Consent-Gated Invite Notifications (Top-Center) */}
      {pendingRequests.length > 0 && (
        <div className="pointer-events-auto fixed top-4 left-1/2 -translate-x-1/2 flex flex-col gap-2 w-80 max-w-[90vw]">
          {pendingRequests.slice(0, 2).map((req) => (
            <div
              key={req.id}
              className="rounded-xl bg-[#0b1020]/95 border border-fuchsia-400/40 p-3 shadow-xl flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{req.fromName}</p>
                <p className="text-[11px] text-fuchsia-300 capitalize truncate">
                  Invited: {req.kind.replace('_', ' ')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => onRespondRequest(req, 'declined')}
                  className="px-2.5 py-1 rounded bg-slate-800 text-[11px] text-slate-300 cursor-pointer"
                >
                  Decline
                </button>
                <button
                  onClick={() => onRespondRequest(req, 'accepted')}
                  className="px-2.5 py-1 rounded bg-cyan-400 text-slate-950 text-[11px] font-semibold cursor-pointer"
                >
                  Accept
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Shared Virtual Date Banner */}
      {activeDate && (
        <div className="pointer-events-auto fixed top-20 left-4 rounded-xl bg-[#150d24]/92 border border-fuchsia-400/40 p-3.5 max-w-xs space-y-2 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-fuchsia-300 flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 fill-current" />
              Date with {activeDate.partnerName}
            </span>
            <button onClick={onEndDate} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
              End
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => onDateMoment('Shared a sunset toast')}
              className="px-2.5 py-1 rounded bg-fuchsia-500/20 border border-fuchsia-400/30 text-[11px] text-fuchsia-200 cursor-pointer"
            >
              Share Toast
            </button>
            <button
              onClick={() => onDateMoment('Danced together under the lights')}
              className="px-2.5 py-1 rounded bg-cyan-500/20 border border-cyan-400/30 text-[11px] text-cyan-200 cursor-pointer"
            >
              Dance Together
            </button>
            <button
              onClick={() => onOpenChatWith(activeDate.partnerUid, activeDate.partnerName)}
              className="px-2.5 py-1 rounded bg-slate-800 text-[11px] text-white cursor-pointer"
            >
              Chat
            </button>
          </div>
        </div>
      )}

      {/* Session objectives give players a clear, lightweight reason to explore. */}
      <div className="city-guide-panel pointer-events-auto fixed bottom-24 left-4 hidden w-[270px] overflow-hidden rounded-2xl border border-white/15 bg-[#080d18]/80 shadow-[0_16px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:block">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-cyan-200/80">City guide</p>
            <p className="mt-0.5 text-xs font-semibold text-white">Tonight's objectives</p>
          </div>
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-wider text-slate-400">
            Session
          </span>
        </div>
        <div className="space-y-3 px-4 py-3">
          {objectives.map((objective) => (
            <div key={objective.label} className="flex items-center justify-between gap-3">
              <span className={`text-[11px] ${objective.complete ? 'text-emerald-200' : 'text-slate-300'}`}>
                {objective.complete && <span className="mr-1.5 text-emerald-300">✓</span>}
                {objective.label}
              </span>
              <span className={`font-mono-tabular text-[10px] ${objective.complete ? 'text-emerald-300' : 'text-slate-500'}`}>
                {objective.value}
              </span>
            </div>
          ))}
        </div>
        {nextObjective && (
          <button
            onClick={() => {
              if (nextObjective.label === 'Explore 3 districts') onOpenModal('map');
              else if (nextObjective.label === 'Discover a venue') onOpenModal('dating');
              else onSpawnVehicle();
            }}
            className="flex w-full items-center justify-between border-t border-white/10 bg-white/[0.035] px-4 py-2.5 text-left text-[10px] font-semibold text-cyan-100 transition hover:bg-white/[0.08] cursor-pointer"
          >
            <span>
              {nextObjective.label === 'Explore 3 districts'
                ? 'Choose a district'
                : nextObjective.label === 'Discover a venue'
                  ? 'Find a hotspot'
                  : 'Call a ride'}
            </span>
            <span aria-hidden="true">→</span>
          </button>
        )}
        {!nextObjective && (
          <div className="border-t border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-2.5 text-[10px] font-semibold text-emerald-200">
            City explored. Make your own story.
          </div>
        )}
      </div>

      {/* Contextual Action Prompts above Bottom Dock */}
      <div className="pointer-events-auto fixed bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {telemetry.inVehicleId && (
          <div className="px-4 py-1.5 rounded-lg bg-[#090d1a]/90 border border-cyan-400/30 text-xs font-mono-tabular text-cyan-200">
            {Math.round(telemetry.speed * 4)} km/h · Press F to exit
          </div>
        )}
        {!telemetry.inVehicleId && telemetry.nearVehicleId && (
          <button
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))}
            className="px-4 py-1.5 rounded-lg bg-[#090d1a]/92 border border-cyan-400/40 text-xs text-cyan-200 cursor-pointer"
          >
            Press F to drive vehicle
          </button>
        )}
        {nearVenue && (
          <button
            onClick={() => onOpenModal('dating')}
            className="px-4 py-1.5 rounded-lg bg-[#180d29]/92 border border-fuchsia-400/45 text-xs text-fuchsia-200 cursor-pointer"
          >
            Press E · {nearVenue.name}
          </button>
        )}
        {nearPlayer && (
          <button
            onClick={() => onOpenNearbyPlayer(nearPlayer.uid)}
            className="px-4 py-1.5 rounded-lg bg-[#090d1a]/92 border border-cyan-400/50 text-xs text-white cursor-pointer"
          >
            Interact with {nearPlayer.username}
          </button>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className={`pointer-events-auto fixed left-1/2 -translate-x-1/2 transition-transform duration-300 ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-30px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="px-3 py-1 rounded-t-lg bg-[#090d1a]/90 border border-b-0 border-white/15 text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show HUD' : 'Hide HUD'}</span>
          </button>
        </div>

        <div className="px-3 py-2 rounded-2xl bg-[#090d1a]/92 border border-white/15 shadow-2xl flex items-center gap-1.5 overflow-x-auto max-w-[94vw]">
          <button
            onClick={() => onTriggerEmote('wave')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Wave
          </button>
          <button
            onClick={() => onTriggerEmote('dance')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Dance
          </button>
          <button
            onClick={() => onTriggerEmote('sit')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Sit
          </button>

          <div className="w-px h-5 bg-white/10 mx-1" />

          <button
            onClick={onSpawnVehicle}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-xs text-cyan-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Car className="w-3.5 h-3.5" />
            <span>Call Ride</span>
          </button>
          <button
            onClick={() => onOpenModal('social')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 text-cyan-300" />
            <span>Social</span>
          </button>
          <button
            onClick={() => onOpenModal('dating')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5 text-fuchsia-400" />
            <span>Dating</span>
          </button>
          <button
            onClick={() => onOpenModal('garage')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Car className="w-3.5 h-3.5 text-sky-300" />
            <span>Garage</span>
          </button>
          <button
            onClick={() => onOpenModal('marketplace')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
            <span>Shop</span>
          </button>
          <button
            onClick={() => onOpenModal('map')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-emerald-300" />
            <span>Map</span>
          </button>
          <button
            onClick={onToggleMute}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => onOpenModal('settings')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
            title="Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onOpenMainMenu}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
            title="Main Menu (Esc)"
          >
            <Menu className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

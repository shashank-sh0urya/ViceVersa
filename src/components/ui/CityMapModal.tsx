import { MapPin, Navigation, X } from 'lucide-react';
import { DISTRICTS, VENUES } from '../../shared/worldData';
import type { RemotePlayerState } from '../../types/game';

interface CityMapModalProps {
  playerX: number;
  playerZ: number;
  remotePlayers: RemotePlayerState[];
  onFastTravel: (x: number, z: number) => void;
  onClose: () => void;
}

export function CityMapModal({
  playerX,
  playerZ,
  remotePlayers,
  onFastTravel,
  onClose,
}: CityMapModalProps) {
  const toPercent = (v: number) => ((v + 200) / 400) * 100;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/85">
      <div className="w-full max-w-4xl rounded-2xl bg-[#0b1020] border border-cyan-400/25 overflow-hidden shadow-2xl flex flex-col md:flex-row">
        {/* Interactive Map Grid */}
        <div className="relative flex-1 aspect-square max-h-[75vh] bg-[#0a2239] overflow-hidden border-b md:border-b-0 md:border-r border-white/10">
          {/* City Landmass */}
          <div
            className="absolute bg-[#161e2e] border border-white/10"
            style={{ left: '10%', top: '3%', width: '70%', height: '94%' }}
          />
          {/* Beach Strip */}
          <div
            className="absolute bg-[#c8a97e]/45"
            style={{ left: '76%', top: '12%', width: '8%', height: '65%' }}
          />

          {/* Districts */}
          {DISTRICTS.map((d) => (
            <button
              key={d.id}
              onClick={() => {
                onFastTravel(d.center[0], d.center[2]);
                onClose();
              }}
              style={{
                left: `${toPercent(d.center[0])}%`,
                top: `${toPercent(d.center[2])}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded bg-slate-950/85 border border-white/20 hover:border-cyan-400 text-[11px] font-display font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {d.name}
            </button>
          ))}

          {/* Venues */}
          {VENUES.map((v) => (
            <button
              key={v.id}
              onClick={() => {
                onFastTravel(v.position[0], v.position[2]);
                onClose();
              }}
              title={v.name}
              style={{
                left: `${toPercent(v.position[0])}%`,
                top: `${toPercent(v.position[2])}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border border-white cursor-pointer"
            >
              <span
                className="block w-full h-full rounded-full"
                style={{ backgroundColor: v.accent }}
              />
            </button>
          ))}

          {/* Remote Players */}
          {remotePlayers.map((rp) => (
            <div
              key={rp.uid}
              title={rp.username}
              style={{
                left: `${toPercent(rp.x)}%`,
                top: `${toPercent(rp.z)}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-fuchsia-400 border border-white"
            />
          ))}

          {/* Local Player */}
          <div
            style={{
              left: `${toPercent(playerX)}%`,
              top: `${toPercent(playerZ)}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-cyan-300 border-2 border-slate-950 shadow-lg"
          />
        </div>

        {/* Fast Travel Directory */}
        <div className="w-full md:w-72 p-5 flex flex-col justify-between bg-[#0b1020]">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-white">Vice City Bay</h3>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Click any district or venue to fast travel immediately.
            </p>
            <div className="space-y-1.5 max-h-[46vh] overflow-y-auto pr-1">
              {DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    onFastTravel(d.center[0], d.center[2]);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-white/10 hover:border-cyan-400/40 text-left cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{d.name}</p>
                    <p className="text-[10px] text-slate-400">{d.subtitle}</p>
                  </div>
                  <Navigation className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-300 inline-block" />
              <span>You</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400 inline-block" />
              <span>Real Players ({remotePlayers.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-3 h-3 text-pink-400" />
              <span>Interactive Date Venues</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

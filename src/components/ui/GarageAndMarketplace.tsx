import { useState } from 'react';
import { Car, Check, ShoppingBag, Sparkles, X } from 'lucide-react';
import { MARKETPLACE_ITEMS, VEHICLES } from '../../shared/worldData';
import type { PrivateAccount, PublicProfile, QualityPreset, TimeOfDay } from '../../types/game';

interface GarageAndMarketplaceProps {
  mode: 'garage' | 'marketplace' | 'settings';
  profile: PublicProfile;
  account: PrivateAccount;
  timeOfDay: TimeOfDay;
  mobileControlsEnabled: boolean;
  isMuted: boolean;
  onSelectVehicle: (vehicleId: string, color: string) => Promise<void>;
  onPurchaseItem: (itemId: string, category: 'outfit' | 'vehicle' | 'emote' | 'apartment', price: number) => Promise<void>;
  onChangeTimeOfDay: (tod: TimeOfDay) => void;
  onChangeQuality: (q: QualityPreset) => Promise<void>;
  onToggleMobileControls: (v: boolean) => void;
  onToggleMute: (v: boolean) => void;
  onUpdatePrivacy: (allowInvites: boolean, showOnline: boolean) => Promise<void>;
  onSpawnVehicle: () => void;
  onClose: () => void;
}

const VEHICLE_COLORS = ['#06b6d4', '#ec4899', '#a855f7', '#f59e0b', '#e2e8f0', '#10b981', '#ef4444'];

export function GarageAndMarketplace({
  mode,
  profile,
  account,
  timeOfDay,
  mobileControlsEnabled,
  isMuted,
  onSelectVehicle,
  onPurchaseItem,
  onChangeTimeOfDay,
  onChangeQuality,
  onToggleMobileControls,
  onToggleMute,
  onUpdatePrivacy,
  onSpawnVehicle,
  onClose,
}: GarageAndMarketplaceProps) {
  const [selectedColor, setSelectedColor] = useState(profile.equippedVehicleColor);
  const [marketFilter, setMarketFilter] = useState<'all' | 'outfit' | 'vehicle' | 'emote' | 'apartment'>('all');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');

  const isOwned = (id: string, cat: 'outfit' | 'vehicle' | 'emote' | 'apartment') => {
    if (cat === 'outfit') return account.ownedOutfits.includes(id);
    if (cat === 'vehicle') return account.ownedVehicles.includes(id);
    if (cat === 'emote') return account.ownedEmotes.includes(id);
    return account.ownedApartments.includes(id);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/82">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#0b1020] border border-cyan-400/25 flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            {mode === 'garage' && <Car className="w-5 h-5 text-cyan-300" />}
            {mode === 'marketplace' && <ShoppingBag className="w-5 h-5 text-fuchsia-300" />}
            <h2 className="font-display text-xl font-bold text-white capitalize">
              {mode === 'garage' ? 'Vehicle Garage & Customs' : mode === 'marketplace' ? 'Vice City Marketplace' : 'Game Settings & Privacy'}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs font-mono-tabular text-cyan-300 font-semibold">
              {account.viceCoins.toLocaleString()} VC
            </span>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {notice && (
          <div className="mx-6 mt-4 px-3.5 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-xs text-cyan-200">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {mode === 'garage' && (
            <>
              <div>
                <p className="text-xs font-medium text-slate-300 mb-2">Custom Paint Finish</p>
                <div className="flex flex-wrap gap-2.5">
                  {VEHICLE_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setSelectedColor(c)}
                      className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                        selectedColor === c ? 'border-cyan-400 scale-110' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {VEHICLES.map((v) => {
                  const owned = account.ownedVehicles.includes(v.id);
                  const equipped = profile.equippedVehicleId === v.id;
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl bg-slate-900/90 border border-white/10 p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="font-display text-base font-bold text-white">{v.name}</h4>
                          <span className="text-xs text-cyan-300">{v.category}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{v.description}</p>
                        <div className="mt-3 flex items-center gap-4 text-[11px] font-mono-tabular text-slate-300">
                          <span>Top Speed: {v.maxSpeed * 4} km/h</span>
                          <span>Seats: {v.seats}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {owned ? (
                          <>
                            <button
                              disabled={busy === v.id}
                              onClick={async () => {
                                setBusy(v.id);
                                await onSelectVehicle(v.id, selectedColor);
                                setBusy('');
                                setNotice(`Equipped ${v.name}.`);
                              }}
                              className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                                equipped
                                  ? 'bg-cyan-400/20 border border-cyan-400 text-cyan-200'
                                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                              }`}
                            >
                              {equipped ? 'Equipped (Apply Paint)' : 'Equip Vehicle'}
                            </button>
                            {equipped && (
                              <button
                                onClick={() => {
                                  onSpawnVehicle();
                                  onClose();
                                }}
                                className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-white hover:bg-slate-700 cursor-pointer"
                              >
                                Call Nearby
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            disabled={account.viceCoins < v.price || busy === v.id}
                            onClick={async () => {
                              setBusy(v.id);
                              await onPurchaseItem(v.id, 'vehicle', v.price);
                              setBusy('');
                              setNotice(`Purchased ${v.name}!`);
                            }}
                            className="flex-1 py-2 rounded-lg bg-fuchsia-500 text-slate-950 text-xs font-semibold hover:bg-fuchsia-400 disabled:opacity-40 cursor-pointer"
                          >
                            Unlock for {v.price.toLocaleString()} VC
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {mode === 'marketplace' && (
            <>
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-900 border border-white/10 w-fit">
                {(['all', 'outfit', 'vehicle', 'emote', 'apartment'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setMarketFilter(cat)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                      marketFilter === cat ? 'bg-cyan-400/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {MARKETPLACE_ITEMS.filter(
                  (it) => marketFilter === 'all' || it.category === marketFilter,
                ).map((item) => {
                  const owned = isOwned(item.id, item.category);
                  return (
                    <div
                      key={`${item.category}_${item.id}`}
                      className="rounded-xl bg-slate-900/90 border border-white/10 p-5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-slate-400">
                          {item.category}
                        </p>
                        <h4 className="font-display text-base font-bold text-white mt-0.5">
                          {item.name}
                        </h4>
                        <p className="text-xs text-slate-400 mt-1">{item.description}</p>
                      </div>
                      {owned ? (
                        <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200 flex items-center gap-1 shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Owned
                        </span>
                      ) : (
                        <button
                          disabled={account.viceCoins < item.price || busy === item.id}
                          onClick={async () => {
                            setBusy(item.id);
                            await onPurchaseItem(item.id, item.category, item.price);
                            setBusy('');
                            setNotice(`Unlocked ${item.name}!`);
                          }}
                          className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-400 text-slate-950 text-xs font-semibold shrink-0 disabled:opacity-40 cursor-pointer"
                        >
                          {item.price} VC
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  All marketplace purchases are cosmetic and recreational. Relationships and dates
                  always require mutual player consent.
                </span>
              </p>
            </>
          )}

          {mode === 'settings' && (
            <div className="space-y-6 max-w-xl">
              <div>
                <h4 className="text-sm font-semibold text-white mb-2">Graphics Quality &amp; Adaptive Resolution</h4>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => onChangeQuality(q)}
                      className={`py-2.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                        account.qualityPreset === q
                          ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-white/10 text-slate-300'
                      }`}
                    >
                      {q === 'low' ? 'Low (Mobile)' : q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-white mb-2">Time of Day</h4>
                <div className="grid grid-cols-4 gap-2">
                  {(['sunrise', 'day', 'sunset', 'night'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      onClick={() => onChangeTimeOfDay(tod)}
                      className={`py-2 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                        timeOfDay === tod
                          ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-white/10 text-slate-300'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-white/10">
                <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                  <span>Show On-Screen Touch Joystick</span>
                  <input
                    type="checkbox"
                    checked={mobileControlsEnabled}
                    onChange={(e) => onToggleMobileControls(e.target.checked)}
                    className="w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                  <span>Mute City Audio &amp; Soundtrack</span>
                  <input
                    type="checkbox"
                    checked={isMuted}
                    onChange={(e) => onToggleMute(e.target.checked)}
                    className="w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                  <span>Allow Social &amp; Date Invitations</span>
                  <input
                    type="checkbox"
                    checked={account.privacyAllowInvites}
                    onChange={(e) => onUpdatePrivacy(e.target.checked, account.privacyShowOnline)}
                    className="w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                  <span>Show Online Presence Status</span>
                  <input
                    type="checkbox"
                    checked={account.privacyShowOnline}
                    onChange={(e) => onUpdatePrivacy(account.privacyAllowInvites, e.target.checked)}
                    className="w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

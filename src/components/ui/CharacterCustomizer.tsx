import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { X, Check } from 'lucide-react';
import { CharacterModel } from '../3d/CharacterSystem';
import { isSoftwareGl } from '../../utils/webglDetect';
import type {
  AccessoryStyle,
  AvatarConfig,
  FacePreset,
  Gender,
  HairStyle,
  OutfitStyle,
} from '../../types/game';

interface CharacterCustomizerProps {
  initialAvatar: AvatarConfig;
  initialUsername: string;
  initialBio: string;
  ownedOutfits: string[];
  onSave: (data: { username: string; bio: string; avatar: AvatarConfig }) => Promise<void>;
  onClose: () => void;
}

const SKIN_TONES = ['#f5cba7', '#e0ac8b', '#d49a73', '#b8764b', '#8d5524', '#5c3818'];
const HAIR_COLORS = ['#1f1a24', '#3b2b20', '#7c4d2b', '#d4a359', '#b91c1c', '#38bdf8', '#e879f9'];
const OUTFIT_COLORS = ['#0ea5e9', '#ec4899', '#a855f7', '#10b981', '#f59e0b', '#f8fafc', '#1e293b'];

export function CharacterCustomizer({
  initialAvatar,
  initialUsername,
  initialBio,
  ownedOutfits,
  onSave,
  onClose,
}: CharacterCustomizerProps) {
  const [avatar, setAvatar] = useState<AvatarConfig>(initialAvatar);
  const [username, setUsername] = useState(initialUsername);
  const [bio, setBio] = useState(initialBio);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        username: username.trim().slice(0, 24) || initialUsername,
        bio: bio.trim().slice(0, 160),
        avatar,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/85">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-[#0b1020] border border-cyan-400/25 flex flex-col md:flex-row shadow-2xl">
        {/* Live 3D Avatar Preview Stage */}
        <div className="relative w-full md:w-[44%] h-72 md:h-auto bg-gradient-to-b from-slate-900 to-[#080c18] border-b md:border-b-0 md:border-r border-white/10">
          <Canvas
            dpr={isSoftwareGl ? 1 : [1, 1.5]}
            camera={{ position: [0, 1.4, 3.1], fov: 42 }}
          >
            <ambientLight intensity={0.75} />
            <directionalLight position={[3, 4, 3]} intensity={1.8} color="#fff1f2" />
            <directionalLight position={[-3, 2, -2]} intensity={0.9} color="#38bdf8" />
            <CharacterModel avatar={avatar} animState="idle" />
            <OrbitControls enablePan={false} minDistance={2.2} maxDistance={4.2} target={[0, 1.0, 0]} />
          </Canvas>
          <div className="absolute bottom-3 left-3 right-3 text-center text-xs text-slate-400 pointer-events-none">
            Drag to rotate avatar
          </div>
        </div>

        {/* Customization Controls */}
        <div className="flex-1 flex flex-col max-h-[90vh]">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Character Atelier</h2>
              <p className="text-xs text-slate-400">Customize your 3D citizen across Vice City Bay</p>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Display Name</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={24}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Body Silhouette</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['female', 'male'] as Gender[]).map((g) => (
                    <button
                      key={g}
                      onClick={() => setAvatar((a) => ({ ...a, gender: g }))}
                      className={`py-2 rounded-lg text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                        avatar.gender === g
                          ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Public Bio</label>
              <input
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={160}
                placeholder="Tell Vice City Bay what brings you out tonight..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Skin Tone</label>
              <div className="flex flex-wrap gap-2.5">
                {SKIN_TONES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setAvatar((a) => ({ ...a, skinTone: c }))}
                    className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer ${
                      avatar.skinTone === c ? 'border-cyan-400 scale-110' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Skin tone ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Hairstyle</label>
                <select
                  value={avatar.hairStyle}
                  onChange={(e) => setAvatar((a) => ({ ...a, hairStyle: e.target.value as HairStyle }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="waves">Long Waves</option>
                  <option value="bob">Sleek Bob</option>
                  <option value="ponytail">High Ponytail</option>
                  <option value="pompadour">Miami Pompadour</option>
                  <option value="fade">Sharp Fade</option>
                  <option value="afro">Voluminous Afro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Expression</label>
                <select
                  value={avatar.facePreset}
                  onChange={(e) => setAvatar((a) => ({ ...a, facePreset: e.target.value as FacePreset }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="warm">Warm</option>
                  <option value="sharp">Sharp</option>
                  <option value="playful">Playful</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Hair Color</label>
              <div className="flex flex-wrap gap-2.5">
                {HAIR_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setAvatar((a) => ({ ...a, hairColor: c }))}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                      avatar.hairColor === c ? 'border-cyan-400 scale-110' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Outfit Style</label>
                <select
                  value={avatar.outfit}
                  onChange={(e) => setAvatar((a) => ({ ...a, outfit: e.target.value as OutfitStyle }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  {[
                    { id: 'resort_linen', label: 'Resort Linen Set' },
                    { id: 'neon_jacket', label: 'Neon Synth Jacket' },
                    { id: 'evening_silk', label: 'Midnight Silk Ensemble' },
                    { id: 'street_hoodie', label: 'Bayfront Streetwear' },
                    { id: 'yacht_blazer', label: 'Marina Riviera Blazer' },
                  ].map((o) => {
                    const unlocked = ownedOutfits.includes(o.id) || o.id === 'resort_linen';
                    return (
                      <option key={o.id} value={o.id} disabled={!unlocked}>
                        {o.label} {!unlocked ? '(Unlock in Marketplace)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Accessory</label>
                <select
                  value={avatar.accessory}
                  onChange={(e) => setAvatar((a) => ({ ...a, accessory: e.target.value as AccessoryStyle }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="none">None</option>
                  <option value="aviators">Coastal Aviators</option>
                  <option value="neon_visor">Neon Visor</option>
                  <option value="gold_chain">Gold Chain</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Outfit Accent Color</label>
              <div className="flex flex-wrap gap-2.5">
                {OUTFIT_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setAvatar((a) => ({ ...a, outfitColor: c }))}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                      avatar.outfitColor === c ? 'border-cyan-400 scale-110' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-white/10 flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-900 border border-white/10 text-sm text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-400 text-slate-950 font-semibold text-sm flex items-center gap-2 hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Look'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

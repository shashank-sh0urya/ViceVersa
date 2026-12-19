import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { CityEnvironment } from './CityEnvironment';
import {
  LocalPlayerTelemetry,
  PlayerAndCamera,
  PlayerInputState,
} from './PlayerAndCamera';
import { isSoftwareGl } from '../../utils/webglDetect';
import type {
  AvatarConfig,
  QualityPreset,
  RemotePlayerState,
  TimeOfDay,
} from '../../types/game';

interface GameWorldProps {
  isMenuMode: boolean;
  isModalOpen: boolean;
  timeOfDay: TimeOfDay;
  quality: QualityPreset;
  selfUid: string;
  username: string;
  avatar: AvatarConfig;
  equippedVehicleId: string;
  equippedVehicleColor: string;
  activeEmote: string | null;
  inputRef: React.MutableRefObject<PlayerInputState>;
  teleportRequestRef: React.MutableRefObject<{ x: number; z: number } | null>;
  spawnPersonalVehicleRef: React.MutableRefObject<boolean>;
  toggleVehicleRef: React.MutableRefObject<boolean>;
  boardPassengerRef: React.MutableRefObject<string | null>;
  remotePlayers: RemotePlayerState[];
  blockedUids: string[];
  onTelemetry: (t: LocalPlayerTelemetry) => void;
  onSyncNetwork: (payload: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    animState: 'idle' | 'walk' | 'run' | 'jump' | 'dance' | 'wave' | 'sit' | 'drive';
    inVehicleId: string | null;
    isDriver: boolean;
    passengerOfUid: string | null;
    speed: number;
    venueTeleport?: boolean;
  }) => void;
  onSelectRemotePlayer: (uid: string) => void;
  onInteractVenue: (venueId: string) => void;
}

export function GameWorld(props: GameWorldProps) {
  const [contextLost, setContextLost] = useState(false);

  const dpr: [number, number] = isSoftwareGl
    ? [1, 1]
    : props.quality === 'low'
      ? [0.75, 1]
      : props.quality === 'medium'
        ? [1, 1.25]
        : [1, 2];

  useEffect(() => {
    // Cleanup handled on canvas unmount
  }, []);

  if (contextLost) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#070913] text-slate-200 p-6 text-center">
        <h2 className="font-display text-2xl font-bold text-cyan-300">Graphics Context Paused</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Your browser temporarily paused the 3D viewport. Click below to restore Vice City Bay.
        </p>
        <button
          onClick={() => setContextLost(false)}
          className="mt-5 px-5 py-2.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors"
        >
          Restore 3D World
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-full h-full bg-[#070913]">
      <Canvas
        shadows={!isSoftwareGl && props.quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 56, near: 0.2, far: 950, position: [120, 40, 120] }}
        gl={{
          antialias: !isSoftwareGl && props.quality !== 'low',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <Suspense fallback={null}>
          <CityEnvironment
            timeOfDay={props.timeOfDay}
            quality={props.quality}
            showDistrictLabels={!props.isMenuMode}
          />
          <PlayerAndCamera
            isMenuMode={props.isMenuMode}
            isModalOpen={props.isModalOpen}
            selfUid={props.selfUid}
            username={props.username}
            avatar={props.avatar}
            equippedVehicleId={props.equippedVehicleId}
            equippedVehicleColor={props.equippedVehicleColor}
            activeEmote={props.activeEmote}
            inputRef={props.inputRef}
            teleportRequestRef={props.teleportRequestRef}
            spawnPersonalVehicleRef={props.spawnPersonalVehicleRef}
            toggleVehicleRef={props.toggleVehicleRef}
            boardPassengerRef={props.boardPassengerRef}
            remotePlayers={props.remotePlayers}
            blockedUids={props.blockedUids}
            onTelemetry={props.onTelemetry}
            onSyncNetwork={props.onSyncNetwork}
            onSelectRemotePlayer={props.onSelectRemotePlayer}
            onInteractVenue={props.onInteractVenue}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CITY_BUILDINGS,
  DEMO_NPCS,
  resolveDistrictAt,
  resolveTerrainHeight,
  VEHICLES,
  VENUES,
  WORLD_BOUNDS,
} from '../../shared/worldData';
import { CharacterModel } from './CharacterSystem';
import { VehicleModel } from './VehicleModel';
import { audioEngine } from '../../utils/proceduralAudio';
import type {
  AnimState,
  AvatarConfig,
  DemoNpc,
  RemotePlayerState,
  VehicleSpec,
} from '../../types/game';

export interface PlayerInputState {
  moveX: number; // -1..1 (mobile joystick)
  moveY: number; // -1..1 (mobile joystick, +1 = forward)
  sprint: boolean;
  jumpRequested: boolean;
  cameraYaw: number;
  cameraPitch: number;
}

export interface LocalPlayerTelemetry {
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  district: string;
  inVehicleId: string | null;
  nearVenueId: string | null;
  nearPlayerUid: string | null;
  nearVehicleId: string | null;
  passengerOfUid: string | null;
}

interface ParkedVehicle {
  id: string;
  specId: string;
  color: string;
  x: number;
  z: number;
  rotY: number;
}

export const INITIAL_PARKED_VEHICLES: ParkedVehicle[] = [
  { id: 'parked_1', specId: 'breeze_cabrio', color: '#06b6d4', x: 93, z: -12, rotY: 0 },
  { id: 'parked_2', specId: 'solaris_gt', color: '#ec4899', x: 25, z: 108, rotY: Math.PI / 2 },
  { id: 'parked_3', specId: 'volt_moto', color: '#a855f7', x: -86, z: 74, rotY: 0.4 },
  { id: 'parked_4', specId: 'sovereign_s', color: '#e2e8f0', x: -64, z: -64, rotY: -0.5 },
  { id: 'parked_5', specId: 'atlas_suv', color: '#f59e0b', x: 112, z: 82, rotY: -Math.PI / 2 },
];

// Pre-allocated math helpers (Zero GC in render loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camDirection = new THREE.Vector3();
const _camIntersection = new THREE.Vector3();
const _camRay = new THREE.Ray();
const CAMERA_BUILDING_BOUNDS = CITY_BUILDINGS.map(
  (building) => new THREE.Box3(
    new THREE.Vector3(
      building.x - building.halfW - 0.8,
      0,
      building.z - building.halfD - 0.8,
    ),
    new THREE.Vector3(
      building.x + building.halfW + 0.8,
      building.height + 5,
      building.z + building.halfD + 0.8,
    ),
  ),
);

function resolveCollisions(
  x: number,
  z: number,
  radius: number,
): { x: number; z: number } {
  let rx = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x));
  let rz = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, z));

  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const b = CITY_BUILDINGS[i];
    const minX = b.x - b.halfW - radius;
    const maxX = b.x + b.halfW + radius;
    const minZ = b.z - b.halfD - radius;
    const maxZ = b.z + b.halfD + radius;

    if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
      const dxLeft = Math.abs(rx - minX);
      const dxRight = Math.abs(maxX - rx);
      const dzTop = Math.abs(rz - minZ);
      const dzBot = Math.abs(maxZ - rz);
      const m = Math.min(dxLeft, dxRight, dzTop, dzBot);
      if (m === dxLeft) rx = minX;
      else if (m === dxRight) rx = maxX;
      else if (m === dzTop) rz = minZ;
      else rz = maxZ;
    }
  }
  return { x: rx, z: rz };
}

interface PlayerAndCameraProps {
  isMenuMode: boolean;
  isModalOpen: boolean;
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
    animState: AnimState;
    inVehicleId: string | null;
    isDriver: boolean;
    passengerOfUid: string | null;
    speed: number;
    venueTeleport?: boolean;
  }) => void;
  onSelectRemotePlayer: (uid: string) => void;
  onInteractVenue: (venueId: string) => void;
}

export function PlayerAndCamera({
  isMenuMode,
  isModalOpen,
  username,
  avatar,
  equippedVehicleId,
  equippedVehicleColor,
  activeEmote,
  inputRef,
  teleportRequestRef,
  spawnPersonalVehicleRef,
  toggleVehicleRef,
  boardPassengerRef,
  remotePlayers,
  blockedUids,
  onTelemetry,
  onSyncNetwork,
  onSelectRemotePlayer,
  onInteractVenue,
}: PlayerAndCameraProps) {
  const { camera, gl } = useThree();
  const playerGroupRef = useRef<THREE.Group>(null);
  const personalVehicleGroupRef = useRef<THREE.Group>(null);

  // Mutable simulation state stored in refs for 60 FPS without React re-renders
  const sim = useRef({
    x: 88,
    y: 0,
    z: -16,
    vy: 0,
    rotY: -Math.PI / 2,
    animState: 'idle' as AnimState,
    moveVelocityX: 0,
    moveVelocityZ: 0,
    inVehicleId: null as string | null,
    vehicleColor: equippedVehicleColor,
    vehicleSpeed: 0,
    steerAngle: 0,
    isDriver: false,
    passengerOfUid: null as string | null,
    personalCar: {
      x: 94,
      z: -16,
      rotY: 0,
    },
    lastTelemetryAt: 0,
    camDistance: 6.8,
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Keyboard & Mouse Orbit listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      keysRef.current[e.code] = true;
      if (e.code === 'KeyF') {
        toggleVehicleRef.current = true;
      }
      if (e.code === 'KeyE') {
        const s = sim.current;
        for (const v of VENUES) {
          if (Math.hypot(v.position[0] - s.x, v.position[2] - s.z) < 9) {
            onInteractVenue(v.id);
            break;
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (isMenuMode || isModalOpen) return;
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      inputRef.current.cameraYaw -= dx * 0.0065;
      inputRef.current.cameraPitch = THREE.MathUtils.clamp(
        inputRef.current.cameraPitch + dy * 0.005,
        0.12,
        1.15,
      );
    };
    const onPointerUp = () => {
      dragRef.current.active = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (isMenuMode || isModalOpen) return;
      sim.current.camDistance = THREE.MathUtils.clamp(
        sim.current.camDistance + e.deltaY * 0.005,
        4.2,
        14,
      );
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, isMenuMode, isModalOpen, inputRef, toggleVehicleRef, onInteractVenue]);

  const equippedSpec: VehicleSpec = useMemo(
    () => VEHICLES.find((v) => v.id === equippedVehicleId) || VEHICLES[0],
    [equippedVehicleId],
  );

  // Sync equipped color when user customizes vehicle
  useEffect(() => {
    sim.current.vehicleColor = equippedVehicleColor;
  }, [equippedVehicleColor]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const s = sim.current;

    // Cinematic Menu Flyover Camera
    if (isMenuMode) {
      const t = state.clock.elapsedTime * 0.11;
      const radius = 145;
      _camDesired.set(Math.cos(t) * radius, 48 + Math.sin(t * 2) * 8, Math.sin(t) * radius);
      camera.position.lerp(_camDesired, 1 - Math.exp(-3 * delta));
      _camTarget.set(0, 10, 0);
      camera.lookAt(_camTarget);
      return;
    }

    // Handle explicit district/venue teleport
    if (teleportRequestRef.current) {
      const tp = teleportRequestRef.current;
      teleportRequestRef.current = null;
      s.inVehicleId = null;
      s.isDriver = false;
      s.passengerOfUid = null;
      s.vehicleSpeed = 0;
      s.moveVelocityX = 0;
      s.moveVelocityZ = 0;
      s.x = tp.x;
      s.z = tp.z;
      s.y = resolveTerrainHeight(tp.x, tp.z);
      s.vy = 0;
      s.personalCar.x = tp.x + 4.5;
      s.personalCar.z = tp.z;
      onSyncNetwork({
        x: s.x,
        y: s.y,
        z: s.z,
        rotY: s.rotY,
        animState: 'idle',
        inVehicleId: null,
        isDriver: false,
        passengerOfUid: null,
        speed: 0,
        venueTeleport: true,
      });
    }

    // Handle spawn personal vehicle nearby
    if (spawnPersonalVehicleRef.current) {
      spawnPersonalVehicleRef.current = false;
      s.personalCar.x = s.x + Math.sin(s.rotY + Math.PI / 2) * 3.8;
      s.personalCar.z = s.z + Math.cos(s.rotY + Math.PI / 2) * 3.8;
      s.personalCar.rotY = s.rotY;
      audioEngine.playUiChime();
    }

    // Handle passenger ride request acceptance
    if (boardPassengerRef.current) {
      const targetDriverUid = boardPassengerRef.current;
      boardPassengerRef.current = null;
      s.passengerOfUid = targetDriverUid;
      s.inVehicleId = 'passenger';
      s.isDriver = false;
      s.animState = 'sit';
    }

    // Handle F key / button Enter or Exit Vehicle
    if (toggleVehicleRef.current) {
      toggleVehicleRef.current = false;
      if (s.inVehicleId || s.passengerOfUid) {
        // Exit vehicle cleanly to driver's side
        s.x += Math.cos(s.rotY) * 2.4;
        s.z -= Math.sin(s.rotY) * 2.4;
        s.inVehicleId = null;
        s.isDriver = false;
        s.passengerOfUid = null;
        s.vehicleSpeed = 0;
        s.moveVelocityX = 0;
        s.moveVelocityZ = 0;
        s.animState = 'idle';
      } else {
        // Check personal vehicle proximity first
        const distPersonal = Math.hypot(s.personalCar.x - s.x, s.personalCar.z - s.z);
        if (distPersonal < 6.0) {
          s.moveVelocityX = 0;
          s.moveVelocityZ = 0;
          s.inVehicleId = equippedSpec.id;
          s.isDriver = true;
          s.x = s.personalCar.x;
          s.z = s.personalCar.z;
          s.rotY = s.personalCar.rotY;
          s.animState = 'drive';
          audioEngine.playEngineRev();
        } else {
          // Check parked city vehicles
          for (const pv of INITIAL_PARKED_VEHICLES) {
            if (Math.hypot(pv.x - s.x, pv.z - s.z) < 6.0) {
              s.moveVelocityX = 0;
              s.moveVelocityZ = 0;
              s.inVehicleId = pv.specId;
              s.vehicleColor = pv.color;
              s.isDriver = true;
              s.x = pv.x;
              s.z = pv.z;
              s.rotY = pv.rotY;
              s.animState = 'drive';
              audioEngine.playEngineRev();
              break;
            }
          }
        }
      }
    }

    // Passenger mode follows remote driver automatically
    if (s.passengerOfUid) {
      const driver = remotePlayers.find((p) => p.uid === s.passengerOfUid);
      if (driver && driver.inVehicleId) {
        s.x = driver.x + Math.cos(driver.rotY) * 0.45;
        s.y = driver.y + 0.35;
        s.z = driver.z - Math.sin(driver.rotY) * 0.45;
        s.rotY = driver.rotY;
        s.animState = 'sit';
      } else {
        s.passengerOfUid = null;
        s.inVehicleId = null;
        s.animState = 'idle';
      }
    } else if (!isModalOpen) {
      const keys = keysRef.current;
      const inp = inputRef.current;
      const rawForward =
        (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
        (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) +
        inp.moveY;
      const rawStrafe =
        (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) -
        (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) +
        inp.moveX;
      const sprint = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || inp.sprint);

      if (s.inVehicleId && s.isDriver) {
        // Vehicle driving physics
        const activeSpec = VEHICLES.find((v) => v.id === s.inVehicleId) || equippedSpec;
        const throttle = THREE.MathUtils.clamp(rawForward, -1, 1);
        const steer = THREE.MathUtils.clamp(-rawStrafe, -1, 1);

        if (Math.abs(throttle) > 0.05) {
          s.vehicleSpeed += throttle * activeSpec.acceleration * delta;
        } else {
          s.vehicleSpeed = THREE.MathUtils.damp(s.vehicleSpeed, 0, 2.8, delta);
        }

        const topRev = -activeSpec.maxSpeed * 0.42;
        s.vehicleSpeed = THREE.MathUtils.clamp(s.vehicleSpeed, topRev, activeSpec.maxSpeed);
        s.steerAngle = THREE.MathUtils.damp(s.steerAngle, steer, 10, delta);

        if (Math.abs(s.vehicleSpeed) > 0.35) {
          const dirSign = s.vehicleSpeed >= 0 ? 1 : -1;
          const speedRatio = Math.min(1, Math.abs(s.vehicleSpeed) / 10);
          s.rotY += steer * activeSpec.handling * speedRatio * dirSign * delta;
        }

        const nextX = s.x + Math.sin(s.rotY) * s.vehicleSpeed * delta;
        const nextZ = s.z + Math.cos(s.rotY) * s.vehicleSpeed * delta;
        const resolved = resolveCollisions(nextX, nextZ, 1.35);
        if (Math.abs(resolved.x - nextX) > 0.05 || Math.abs(resolved.z - nextZ) > 0.05) {
          s.vehicleSpeed *= 0.45;
        }
        s.x = resolved.x;
        s.z = resolved.z;
        s.y = resolveTerrainHeight(s.x, s.z);
        s.animState = 'drive';

        // Keep personal car synced if driving it
        if (s.inVehicleId === equippedSpec.id) {
          s.personalCar.x = s.x;
          s.personalCar.z = s.z;
          s.personalCar.rotY = s.rotY;
        }
      } else {
        // On-foot movement relative to camera yaw
        const len = Math.hypot(rawForward, rawStrafe);
        const normF = len > 1 ? rawForward / len : rawForward;
        const normS = len > 1 ? rawStrafe / len : rawStrafe;

        _forward.set(-Math.sin(inp.cameraYaw), 0, -Math.cos(inp.cameraYaw));
        _right.set(Math.cos(inp.cameraYaw), 0, -Math.sin(inp.cameraYaw));

        const moveDirX = _forward.x * normF + _right.x * normS;
        const moveDirZ = _forward.z * normF + _right.z * normS;
        const moveMag = Math.hypot(moveDirX, moveDirZ);
        const targetSpeed = moveMag > 0.08
          ? (sprint ? 11.2 : 6.0) * Math.min(1, moveMag)
          : 0;
        const targetVelocityX = moveMag > 0.08 ? (moveDirX / moveMag) * targetSpeed : 0;
        const targetVelocityZ = moveMag > 0.08 ? (moveDirZ / moveMag) * targetSpeed : 0;
        const acceleration = moveMag > 0.08 ? (sprint ? 12 : 15) : 13;
        s.moveVelocityX = THREE.MathUtils.damp(s.moveVelocityX, targetVelocityX, acceleration, delta);
        s.moveVelocityZ = THREE.MathUtils.damp(s.moveVelocityZ, targetVelocityZ, acceleration, delta);
        s.vehicleSpeed = Math.hypot(s.moveVelocityX, s.moveVelocityZ);

        if (s.vehicleSpeed > 0.15) {
          const targetRot = Math.atan2(s.moveVelocityX, s.moveVelocityZ);
          // Shortest angular interpolation
          let diff = targetRot - s.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          s.rotY += diff * (1 - Math.exp(-12 * delta));

          const nextX = s.x + s.moveVelocityX * delta;
          const nextZ = s.z + s.moveVelocityZ * delta;
          const resolved = resolveCollisions(nextX, nextZ, 0.55);
          s.x = resolved.x;
          s.z = resolved.z;
          if (Math.abs(resolved.x - nextX) > 0.01) s.moveVelocityX = 0;
          if (Math.abs(resolved.z - nextZ) > 0.01) s.moveVelocityZ = 0;
        }

        // Jump & Gravity
        const groundY = resolveTerrainHeight(s.x, s.z);
        if ((keys['Space'] || inp.jumpRequested) && s.y <= groundY + 0.05) {
          s.vy = 7.4;
          inp.jumpRequested = false;
        }
        s.vy -= 20 * delta;
        s.y += s.vy * delta;
        if (s.y <= groundY) {
          s.y = groundY;
          s.vy = 0;
        }

        if (s.y > groundY + 0.12) {
          s.animState = 'jump';
        } else if (s.vehicleSpeed > 0.45) {
          s.animState = sprint && s.vehicleSpeed > 7 ? 'run' : 'walk';
        } else if (activeEmote) {
          s.animState = (activeEmote === 'dance' || activeEmote === 'wave' || activeEmote === 'sit')
            ? (activeEmote as AnimState)
            : 'idle';
        } else {
          s.animState = 'idle';
        }
      }
    }

    // Apply transform to local player group
    if (playerGroupRef.current) {
      playerGroupRef.current.position.set(s.x, s.y, s.z);
      playerGroupRef.current.rotation.y = s.rotY;
    }

    if (personalVehicleGroupRef.current) {
      const py = resolveTerrainHeight(s.personalCar.x, s.personalCar.z);
      personalVehicleGroupRef.current.position.set(s.personalCar.x, py, s.personalCar.z);
      personalVehicleGroupRef.current.rotation.y = s.personalCar.rotY;
      personalVehicleGroupRef.current.visible = !(s.inVehicleId === equippedSpec.id && s.isDriver);
    }

    // Smooth Third-Person Camera Follow with exponential damping
    const yaw = inputRef.current.cameraYaw;
    const pitch = inputRef.current.cameraPitch;
    const dist = s.inVehicleId ? s.camDistance * 1.32 : s.camDistance;

    _camTarget.set(s.x, s.y + (s.inVehicleId ? 1.55 : 1.75), s.z);
    _camDesired.set(
      _camTarget.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      _camTarget.y + Math.sin(pitch) * dist,
      _camTarget.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    _camDirection.subVectors(_camDesired, _camTarget);
    const desiredDistance = _camDirection.length();
    _camDirection.normalize();
    _camRay.set(_camTarget, _camDirection);
    let safeDistance = desiredDistance;
    for (const bounds of CAMERA_BUILDING_BOUNDS) {
      const hit = _camRay.intersectBox(bounds, _camIntersection);
      if (hit) {
        safeDistance = Math.min(safeDistance, hit.distanceTo(_camTarget) - 0.45);
      }
    }
    if (safeDistance < desiredDistance) {
      _camDesired.copy(_camTarget).addScaledVector(_camDirection, Math.max(2.4, safeDistance));
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, _camDesired.x, 10, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, Math.max(0.8, _camDesired.y), 10, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, _camDesired.z, 10, delta);
    camera.lookAt(_camTarget);

    // Subtle speed FOV cue
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = s.inVehicleId ? 58 + Math.min(14, Math.abs(s.vehicleSpeed) * 0.35) : 56;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, delta);
        camera.updateProjectionMatrix();
      }
    }

    // Network synchronization (~20 Hz) + UI HUD telemetry (~8 Hz)
    onSyncNetwork({
      x: s.x,
      y: s.y,
      z: s.z,
      rotY: s.rotY,
      animState: s.animState,
      inVehicleId: s.inVehicleId,
      isDriver: s.isDriver,
      passengerOfUid: s.passengerOfUid,
      speed: Math.abs(s.vehicleSpeed),
    });

    const now = performance.now();
    if (now - s.lastTelemetryAt > 120) {
      s.lastTelemetryAt = now;
      let nearVenueId: string | null = null;
      for (const v of VENUES) {
        if (Math.hypot(v.position[0] - s.x, v.position[2] - s.z) < 9) {
          nearVenueId = v.id;
          break;
        }
      }
      let nearPlayerUid: string | null = null;
      let bestPDist = 8.5;
      for (const rp of remotePlayers) {
        if (blockedUids.includes(rp.uid)) continue;
        const d = Math.hypot(rp.x - s.x, rp.z - s.z);
        if (d < bestPDist) {
          bestPDist = d;
          nearPlayerUid = rp.uid;
        }
      }
      let nearVehicleId: string | null = null;
      if (!s.inVehicleId) {
        if (Math.hypot(s.personalCar.x - s.x, s.personalCar.z - s.z) < 6) {
          nearVehicleId = equippedSpec.id;
        } else {
          for (const pv of INITIAL_PARKED_VEHICLES) {
            if (Math.hypot(pv.x - s.x, pv.z - s.z) < 6) {
              nearVehicleId = pv.specId;
              break;
            }
          }
        }
      }

      onTelemetry({
        x: s.x,
        y: s.y,
        z: s.z,
        rotY: s.rotY,
        speed: Math.abs(s.vehicleSpeed),
        district: resolveDistrictAt(s.x, s.z).name,
        inVehicleId: s.inVehicleId,
        nearVenueId,
        nearPlayerUid,
        nearVehicleId,
        passengerOfUid: s.passengerOfUid,
      });
    }
  });

  const activeDrivingSpec =
    VEHICLES.find((v) => v.id === sim.current.inVehicleId) || equippedSpec;

  return (
    <group>
      {/* Local Player Avatar / Driven Vehicle */}
      {!isMenuMode && (
        <group ref={playerGroupRef} position={[88, 0, -16]}>
          {sim.current.inVehicleId && sim.current.isDriver ? (
            <group>
              <VehicleModel
                spec={activeDrivingSpec}
                color={sim.current.vehicleColor}
                speed={sim.current.vehicleSpeed}
                steerAngle={sim.current.steerAngle}
                hasDriver
              />
              {/* Seated Driver Avatar inside vehicle */}
              <group position={activeDrivingSpec.category === 'Motorcycle' ? [0, 0.45, -0.1] : [-0.42, 0.35, -0.15]}>
                <CharacterModel avatar={avatar} animState="drive" nameTag={username} />
              </group>
            </group>
          ) : (
            <CharacterModel
              avatar={avatar}
              animState={sim.current.animState}
              activeEmote={activeEmote}
              nameTag={username}
            />
          )}
        </group>
      )}

      {/* Personal Parked Vehicle */}
      {!isMenuMode && (
        <group ref={personalVehicleGroupRef} position={[94, 0, -16]}>
          <VehicleModel
            spec={equippedSpec}
            color={equippedVehicleColor}
            onClick={() => {
              toggleVehicleRef.current = true;
            }}
          />
        </group>
      )}

      {/* Ambient City Parked Vehicles */}
      {INITIAL_PARKED_VEHICLES.map((pv) => {
        const spec = VEHICLES.find((v) => v.id === pv.specId) || VEHICLES[0];
        return (
          <group
            key={pv.id}
            position={[pv.x, resolveTerrainHeight(pv.x, pv.z), pv.z]}
            rotation={[0, pv.rotY, 0]}
          >
            <VehicleModel
              spec={spec}
              color={pv.color}
              onClick={() => {
                toggleVehicleRef.current = true;
              }}
            />
          </group>
        );
      })}

      {/* Real Authenticated Remote Multiplayer Players */}
      {remotePlayers
        .filter((rp) => !blockedUids.includes(rp.uid))
        .map((rp) => (
          <RemotePlayerEntity
            key={rp.uid}
            player={rp}
            onSelect={() => onSelectRemotePlayer(rp.uid)}
          />
        ))}

      {/* Clearly Marked Demo Environmental Background NPCs */}
      {DEMO_NPCS.map((npc) => (
        <DemoNpcEntity key={npc.id} npc={npc} />
      ))}
    </group>
  );
}

function RemotePlayerEntity({
  player,
  onSelect,
}: {
  player: RemotePlayerState;
  onSelect: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const spec = useMemo(
    () => VEHICLES.find((v) => v.id === player.inVehicleId) || VEHICLES[0],
    [player.inVehicleId],
  );

  useFrame((_state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.position.x = THREE.MathUtils.damp(groupRef.current.position.x, player.x, 12, delta);
    groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, player.y, 12, delta);
    groupRef.current.position.z = THREE.MathUtils.damp(groupRef.current.position.z, player.z, 12, delta);

    let diff = player.rotY - groupRef.current.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    groupRef.current.rotation.y += diff * (1 - Math.exp(-12 * delta));
  });

  return (
    <group ref={groupRef} position={[player.x, player.y, player.z]} rotation={[0, player.rotY, 0]}>
      {player.inVehicleId && player.isDriver ? (
        <group>
          <VehicleModel
            spec={spec}
            color={player.vehicleColor || spec.defaultColor}
            speed={player.speed}
            hasDriver
            onClick={onSelect}
          />
          <group position={spec.category === 'Motorcycle' ? [0, 0.45, -0.1] : [-0.42, 0.35, -0.15]}>
            <CharacterModel
              avatar={player.avatar}
              animState="drive"
              nameTag={player.username}
              status={player.status}
              onClick={onSelect}
            />
          </group>
        </group>
      ) : (
        <CharacterModel
          avatar={player.avatar}
          animState={player.animState}
          activeEmote={player.activeEmote}
          nameTag={player.username}
          status={player.status}
          onClick={onSelect}
        />
      )}
    </group>
  );
}

function DemoNpcEntity({ npc }: { npc: DemoNpc }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime * npc.speed + npc.phase;
    if (npc.activity === 'stroll') {
      const nx = npc.anchor[0] + Math.cos(t * 0.4) * npc.patrolRadius;
      const nz = npc.anchor[2] + Math.sin(t * 0.4) * npc.patrolRadius;
      const ny = resolveTerrainHeight(nx, nz);
      groupRef.current.position.set(nx, ny, nz);
      groupRef.current.rotation.y = -t * 0.4;
    } else {
      groupRef.current.position.set(npc.anchor[0], npc.anchor[1], npc.anchor[2]);
    }
  });

  return (
    <group ref={groupRef} position={npc.anchor}>
      <CharacterModel
        avatar={npc.avatar}
        animState={npc.activity === 'dance' ? 'dance' : npc.activity === 'stroll' ? 'walk' : 'idle'}
        nameTag={npc.label}
        subLabel="Environmental Background"
        isDemoNpc
      />
    </group>
  );
}

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SpriteLabel } from './SpriteLabel';
import { CITY_BUILDINGS, DISTRICTS, VENUES } from '../../shared/worldData';
import {
  createAsphaltTexture,
  createBuildingFacadeTexture,
  createSkyTexture,
  createSidewalkTexture,
  createWaterNormalTexture,
} from '../../utils/proceduralTextures';
import { isSoftwareGl } from '../../utils/webglDetect';
import type { QualityPreset, TimeOfDay } from '../../types/game';

interface CityEnvironmentProps {
  timeOfDay: TimeOfDay;
  quality: QualityPreset;
  onSelectVenue?: (venueId: string) => void;
  showDistrictLabels?: boolean;
}

const LIGHTING_PRESETS: Record<
  TimeOfDay,
  {
    skyTop: string;
    fogColor: string;
    fogDensity: number;
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    neonBoost: number;
  }
> = {
  sunrise: {
    skyTop: '#31234a',
    fogColor: '#fda4af',
    fogDensity: 0.0022,
    sunPos: [160, 42, -60],
    sunColor: '#fdba74',
    sunIntensity: 1.85,
    hemiSky: '#f9a8d4',
    hemiGround: '#1e293b',
    hemiIntensity: 0.9,
    neonBoost: 0.9,
  },
  day: {
    skyTop: '#1d4ed8',
    fogColor: '#7dd3fc',
    fogDensity: 0.0016,
    sunPos: [95, 140, 60],
    sunColor: '#fffbeb',
    sunIntensity: 2.2,
    hemiSky: '#bae6fd',
    hemiGround: '#334155',
    hemiIntensity: 1.0,
    neonBoost: 0.45,
  },
  sunset: {
    skyTop: '#1e1b4b',
    fogColor: '#c084fc',
    fogDensity: 0.0024,
    sunPos: [170, 26, 40],
    sunColor: '#fb7185',
    sunIntensity: 1.9,
    hemiSky: '#f472b6',
    hemiGround: '#1e1b4b',
    hemiIntensity: 0.85,
    neonBoost: 1.4,
  },
  night: {
    skyTop: '#040714',
    fogColor: '#0b1126',
    fogDensity: 0.0028,
    sunPos: [-90, 110, -80],
    sunColor: '#93c5fd',
    sunIntensity: 0.75,
    hemiSky: '#312e81',
    hemiGround: '#090d16',
    hemiIntensity: 0.65,
    neonBoost: 2.1,
  },
};

export function CityEnvironment({
  timeOfDay,
  quality,
  showDistrictLabels = true,
}: CityEnvironmentProps) {
  const { gl, scene } = useThree();
  const waterMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbRef = useRef<THREE.InstancedMesh>(null);
  const lampPoolRef = useRef<THREE.InstancedMesh>(null);
  const palmFrondRef = useRef<THREE.InstancedMesh>(null);
  const skyDomeRef = useRef<THREE.Mesh>(null);

  const preset = LIGHTING_PRESETS[timeOfDay];
  const skyTexture = useMemo(
    () => createSkyTexture(preset.skyTop, preset.fogColor, timeOfDay),
    [preset.fogColor, preset.skyTop, timeOfDay],
  );
  const sunPosition = useMemo(
    () => new THREE.Vector3(...preset.sunPos).setLength(700),
    [preset.sunPos],
  );

  useEffect(() => () => skyTexture.dispose(), [skyTexture]);

  // Studio environment reflections (PMREMGenerator + RoomEnvironment)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();
    return () => {
      envTex.dispose();
    };
  }, [gl, scene]);

  // Background + horizon fog synced to time of day
  useEffect(() => {
    scene.background = new THREE.Color(preset.fogColor);
    scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
  }, [scene, preset.fogColor, preset.fogDensity]);

  const maxAniso = useMemo(() => (isSoftwareGl ? 1 : gl.capabilities.getMaxAnisotropy()), [gl]);

  const textures = useMemo(() => {
    const asphalt = createAsphaltTexture(maxAniso);
    asphalt.repeat.set(1, 24);
    const roadCross = createAsphaltTexture(maxAniso);
    roadCross.repeat.set(1, 24);
    const sidewalk = createSidewalkTexture(maxAniso);
    const waterNormal = createWaterNormalTexture();
    const facades = {
      '#22d3ee': createBuildingFacadeTexture('#22d3ee', maxAniso),
      '#38bdf8': createBuildingFacadeTexture('#38bdf8', maxAniso),
      '#818cf8': createBuildingFacadeTexture('#818cf8', maxAniso),
      '#a855f7': createBuildingFacadeTexture('#a855f7', maxAniso),
      '#c084fc': createBuildingFacadeTexture('#c084fc', maxAniso),
      '#ec4899': createBuildingFacadeTexture('#ec4899', maxAniso),
      '#f472b6': createBuildingFacadeTexture('#f472b6', maxAniso),
      '#fb7185': createBuildingFacadeTexture('#fb7185', maxAniso),
      '#34d399': createBuildingFacadeTexture('#34d399', maxAniso),
      '#fbbf24': createBuildingFacadeTexture('#fbbf24', maxAniso),
      '#f59e0b': createBuildingFacadeTexture('#f59e0b', maxAniso),
      '#f97316': createBuildingFacadeTexture('#f97316', maxAniso),
    } as Record<string, THREE.CanvasTexture>;

    return { asphalt, roadCross, sidewalk, waterNormal, facades };
  }, [maxAniso]);

  useEffect(() => {
    return () => {
      textures.asphalt.dispose();
      textures.roadCross.dispose();
      textures.sidewalk.dispose();
      textures.waterNormal.dispose();
      Object.values(textures.facades).forEach((t) => t.dispose());
    };
  }, [textures]);

  // Palm tree & streetlamp instanced placement
  const palmPositions = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    // Ocean Boulevard coastal palm row
    for (let z = -110; z <= 95; z += 18) {
      pts.push([108, 0, z]);
      // Leave the default spawn's camera line clear.
      if (Math.hypot(90 - 88, z + 9 + 16) > 12) {
        pts.push([90, 0, z + 9]);
      }
    }
    // Romance District & Downtown avenue palms
    for (let x = -115; x <= 60; x += 28) {
      pts.push([x, 0, 22]);
      pts.push([x, 0, -22]);
    }
    // Luxury Hills & Marina palms
    pts.push([-120, 3.2, -135], [-138, 3.6, -125], [-115, 2.8, -155], [116, 0, 72], [116, 0, 102]);
    return pts;
  }, []);

  const lampPositions = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = -130; i <= 90; i += 28) {
      pts.push([i, 0, -10]);
      pts.push([i, 0, 10]);
      pts.push([-10, 0, i]);
      pts.push([10, 0, i]);
    }
    return pts;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    if (palmTrunkRef.current && palmCrownRef.current && palmFrondRef.current) {
      palmPositions.forEach(([x, y, z], idx) => {
        const scale = 0.85 + ((idx * 17) % 10) * 0.03;
        dummy.position.set(x, y + 3.4 * scale, z);
        dummy.rotation.set(((idx % 5) - 2) * 0.04, idx * 1.1, ((idx % 3) - 1) * 0.05);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        palmTrunkRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, y + 6.7 * scale, z);
        dummy.rotation.set(0, idx * 0.7, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        palmCrownRef.current!.setMatrixAt(idx, dummy.matrix);

        color.setHSL(0.35 + ((idx % 4) - 2) * 0.02, 0.58, 0.28 + (idx % 3) * 0.035);
        palmCrownRef.current!.setColorAt(idx, color);

        for (let leaf = 0; leaf < 6; leaf++) {
          const angle = (leaf / 6) * Math.PI * 2 + idx * 0.37;
          dummy.position.set(x, y + 6.55 * scale, z);
          dummy.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(Math.cos(angle), -0.42, Math.sin(angle)).normalize(),
          );
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          const leafIndex = idx * 6 + leaf;
          palmFrondRef.current!.setMatrixAt(leafIndex, dummy.matrix);
          color.setHSL(0.34 + ((idx + leaf) % 5) * 0.009, 0.6, 0.27 + ((idx + leaf) % 3) * 0.035);
          palmFrondRef.current!.setColorAt(leafIndex, color);
        }
      });
      palmTrunkRef.current.instanceMatrix.needsUpdate = true;
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      palmFrondRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) palmCrownRef.current.instanceColor.needsUpdate = true;
      if (palmFrondRef.current.instanceColor) palmFrondRef.current.instanceColor.needsUpdate = true;
      palmTrunkRef.current.computeBoundingSphere();
      palmCrownRef.current.computeBoundingSphere();
      palmFrondRef.current.computeBoundingSphere();
    }

    if (lampPostRef.current && lampBulbRef.current && lampPoolRef.current) {
      lampPositions.forEach(([x, y, z], idx) => {
        dummy.position.set(x, y + 2.6, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, y + 5.25, z);
        dummy.updateMatrix();
        lampBulbRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, 0.035, z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPoolRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampBulbRef.current.instanceMatrix.needsUpdate = true;
      lampPoolRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.computeBoundingSphere();
      lampBulbRef.current.computeBoundingSphere();
      lampPoolRef.current.computeBoundingSphere();
    }
  }, [palmPositions, lampPositions]);

  // Atmospheric coastal particles (fireflies / sea shimmer)
  const particleCount = quality === 'low' ? 120 : quality === 'medium' ? 240 : 420;
  const particleGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 320;
      pos[i * 3 + 1] = 1.2 + Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 320;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [particleCount]);

  useEffect(() => () => particleGeo.dispose(), [particleGeo]);

  useFrame((state, delta) => {
    if (skyDomeRef.current) {
      skyDomeRef.current.rotation.y = state.clock.elapsedTime * 0.0015;
    }
    if (waterMatRef.current && waterMatRef.current.normalMap) {
      waterMatRef.current.normalMap.offset.x += delta * 0.018;
      waterMatRef.current.normalMap.offset.y += delta * 0.012;
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = state.clock.elapsedTime * 0.008;
    }
  });

  const shadowSize = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 2048;

  return (
    <group>
      <mesh ref={skyDomeRef} frustumCulled={false} renderOrder={-100}>
        <sphereGeometry args={[790, 48, 32]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <group position={sunPosition}>
        <mesh>
          <sphereGeometry args={[10, 24, 24]} />
          <meshBasicMaterial color={timeOfDay === 'night' ? '#b9d9ff' : '#fff1d2'} toneMapped={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[26, 24, 24]} />
          <meshBasicMaterial
            color={timeOfDay === 'night' ? '#7cb9ff' : '#ffba9a'}
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Balanced 3-Point Atmospheric Lighting Rig */}
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]} />
      <directionalLight
        position={preset.sunPos}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow={!isSoftwareGl && quality !== 'low'}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={10}
        shadow-camera-far={420}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      {/* Cool Rim Light */}
      <directionalLight position={[-120, 60, 120]} color="#38bdf8" intensity={0.45} />

      {/* Extended Ocean Floor & Realistic Reflective Bay Water */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, 0]} receiveShadow>
        <planeGeometry args={[1800, 1800]} />
        <meshStandardMaterial
          ref={waterMatRef}
          color={timeOfDay === 'night' ? '#071b2e' : '#0c4a6e'}
          roughness={0.14}
          metalness={0.78}
          normalMap={textures.waterNormal}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          envMapIntensity={1.6}
        />
      </mesh>

      {/* Main City Landmass */}
      <mesh position={[-22, -0.18, 0]} receiveShadow>
        <boxGeometry args={[280, 0.36, 390]} />
        <meshStandardMaterial map={textures.sidewalk} color="#546078" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Golden Sandy Beach Strip (Ocean Boulevard East Coast) */}
      <mesh position={[126, -0.15, -20]} receiveShadow>
        <boxGeometry args={[36, 0.32, 260]} />
        <meshStandardMaterial color="#d4b483" roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Luxury Hills Elevated Mound (NW) */}
      <mesh position={[-130, 1.4, -145]} receiveShadow>
        <cylinderGeometry args={[48, 66, 3.6, 28]} />
        <meshStandardMaterial color="#274c3b" roughness={0.9} />
      </mesh>

      {/* Primary Road Network (Offset +0.03 above ground to avoid Z-fighting) */}
      {/* Main East-West Boulevard */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[-15, 0.03, 0]} receiveShadow>
        <planeGeometry args={[16, 290]} />
        <meshStandardMaterial map={textures.asphalt} roughness={0.75} metalness={0.1} />
      </mesh>
      {/* Main North-South Avenue */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, -10]} receiveShadow>
        <planeGeometry args={[16, 340]} />
        <meshStandardMaterial map={textures.roadCross} roughness={0.75} metalness={0.1} />
      </mesh>
      {/* Ocean Boulevard Coastal Drive */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[99, 0.04, -10]} receiveShadow>
        <planeGeometry args={[14, 270]} />
        <meshStandardMaterial map={textures.roadCross} roughness={0.72} metalness={0.12} />
      </mesh>
      {/* Downtown / Neon West Connector */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-74, 0.04, -10]} receiveShadow>
        <planeGeometry args={[14, 270]} />
        <meshStandardMaterial map={textures.roadCross} roughness={0.75} metalness={0.1} />
      </mesh>
      {/* Romance / Neon South Cross-Street */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[-10, 0.03, 44]} receiveShadow>
        <planeGeometry args={[12, 230]} />
        <meshStandardMaterial map={textures.asphalt} roughness={0.75} metalness={0.1} />
      </mesh>
      {/* Shopping / Downtown North Cross-Street */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[-25, 0.03, -84]} receiveShadow>
        <planeGeometry args={[12, 220]} />
        <meshStandardMaterial map={textures.asphalt} roughness={0.75} metalness={0.1} />
      </mesh>

      {/* Racing District Oval Circuit + Neon Start Gantry */}
      <group position={[25, 0.05, 130]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[28, 40, 48]} />
          <meshStandardMaterial color="#1f2534" roughness={0.65} metalness={0.15} />
        </mesh>
        {/* Neon Start/Finish Gantry */}
        <mesh position={[-34, 3.2, 0]}>
          <boxGeometry args={[1.2, 6.4, 1.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[-34, 3.2, 12]}>
          <boxGeometry args={[1.2, 6.4, 1.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[-34, 6.2, 6]}>
          <boxGeometry args={[1.6, 1.2, 13.5]} />
          <meshStandardMaterial
            color="#f97316"
            emissive="#f97316"
            emissiveIntensity={preset.neonBoost}
          />
        </mesh>
      </group>

      {/* Marina Pier & Multi-Part Docked Luxury Yachts */}
      <group position={[122, 0.15, 88]}>
        {/* Main Wooden Pier */}
        <mesh position={[8, 0, 0]} receiveShadow>
          <boxGeometry args={[46, 0.35, 10]} />
          <meshStandardMaterial color="#5c4033" roughness={0.85} />
        </mesh>
        {/* Bridge Approach Ramp */}
        <mesh position={[-15, 0.15, 0]} receiveShadow>
          <boxGeometry args={[12, 0.4, 10]} />
          <meshStandardMaterial color="#475569" roughness={0.7} />
        </mesh>
        {/* Docked Yachts (Composite 6-part models) */}
        {[
          { z: -11, x: 18, color: '#f8fafc', accent: '#2dd4bf' },
          { z: 11, x: 22, color: '#e2e8f0', accent: '#38bdf8' },
        ].map((y, idx) => (
          <group key={idx} position={[y.x, -0.1, y.z]}>
            {/* Hull */}
            <mesh position={[0, 0.7, 0]} castShadow>
              <boxGeometry args={[16, 1.4, 4.4]} />
              <meshStandardMaterial color={y.color} roughness={0.25} metalness={0.3} />
            </mesh>
            {/* Bow taper */}
            <mesh position={[9.2, 0.8, 0]} rotation={[0, Math.PI / 4, 0]}>
              <boxGeometry args={[3.1, 1.35, 3.1]} />
              <meshStandardMaterial color={y.color} roughness={0.25} metalness={0.3} />
            </mesh>
            {/* Teak Sun Deck */}
            <mesh position={[-1, 1.45, 0]}>
              <boxGeometry args={[13, 0.15, 3.8]} />
              <meshStandardMaterial color="#92623a" roughness={0.7} />
            </mesh>
            {/* Glass Bridge Cabin */}
            <mesh position={[1.5, 2.35, 0]}>
              <boxGeometry args={[6.5, 1.6, 3.2]} />
              <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} />
            </mesh>
            {/* Upper Flybridge */}
            <mesh position={[1.2, 3.25, 0]}>
              <boxGeometry args={[4.5, 0.3, 2.8]} />
              <meshStandardMaterial color="#ffffff" roughness={0.3} />
            </mesh>
            {/* Neon Waterline Strip */}
            <mesh position={[0, 0.2, 2.22]}>
              <boxGeometry args={[15, 0.14, 0.08]} />
              <meshStandardMaterial color={y.accent} emissive={y.accent} emissiveIntensity={preset.neonBoost} />
            </mesh>
          </group>
        ))}
      </group>

      {/* City Buildings (Composite Podium + Tower + Neon Crown) */}
      {CITY_BUILDINGS.map((b, i) => {
        const baseY = b.district === 'luxury_hills' ? 3.0 : 0;
        const tex = b.neonAccent ? textures.facades[b.neonAccent] : undefined;
        return (
          <group key={i} position={[b.x, baseY, b.z]}>
            {/* Ground Podium */}
            <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.halfW * 2 + 1.2, 2.4, b.halfD * 2 + 1.2]} />
              <meshStandardMaterial color="#111827" roughness={0.7} metalness={0.25} />
            </mesh>
            {/* Main Facade Tower */}
            <mesh position={[0, b.height / 2 + 1.2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.halfW * 2, b.height, b.halfD * 2]} />
              <meshStandardMaterial
                map={tex}
                color={b.color}
                roughness={0.38}
                metalness={0.55}
              />
            </mesh>
            {/* Neon Roof Crown */}
            {b.neonAccent && (
              <mesh position={[0, b.height + 1.5, 0]}>
                <boxGeometry args={[b.halfW * 2 + 0.4, 0.65, b.halfD * 2 + 0.4]} />
                <meshStandardMaterial
                  color={b.neonAccent}
                  emissive={b.neonAccent}
                  emissiveIntensity={preset.neonBoost}
                  roughness={0.2}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Detailed Venue Exteriors & Interiors (Starlight Café & Club Mirage) */}
      {/* 1. Starlight Espresso Café Patio & Interior Seating */}
      <group position={[-20, 0, 44]}>
        <mesh position={[0, 0.08, 0]} receiveShadow>
          <boxGeometry args={[14, 0.16, 10]} />
          <meshStandardMaterial color="#3b2638" roughness={0.65} />
        </mesh>
        {/* Warm Pergola Canopy Pillars */}
        {[-6, 6].map((px) =>
          [-4, 4].map((pz) => (
            <mesh key={`${px}_${pz}`} position={[px, 2.1, pz]}>
              <cylinderGeometry args={[0.14, 0.14, 4.2, 10]} />
              <meshStandardMaterial color="#1e1b2e" metalness={0.6} roughness={0.3} />
            </mesh>
          )),
        )}
        {/* Glowing Rose Canopy */}
        <mesh position={[0, 4.2, 0]}>
          <boxGeometry args={[13, 0.2, 9]} />
          <meshStandardMaterial
            color="#f472b6"
            emissive="#f472b6"
            emissiveIntensity={preset.neonBoost * 0.6}
            transparent
            opacity={0.75}
          />
        </mesh>
        {/* Café Tables & Chairs */}
        {[-3.2, 0, 3.2].map((tx) => (
          <group key={tx} position={[tx, 0.16, 0]}>
            <mesh position={[0, 0.72, 0]}>
              <cylinderGeometry args={[0.65, 0.65, 0.08, 16]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.36, 0]}>
              <cylinderGeometry args={[0.08, 0.18, 0.72, 10]} />
              <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.2} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 2. Club Mirage Illuminated Dance Plaza (Neon District) */}
      <group position={[-95, 0, 72]}>
        <mesh position={[0, 0.09, 0]} receiveShadow>
          <boxGeometry args={[14, 0.18, 14]} />
          <meshStandardMaterial
            color="#4c1d95"
            emissive="#a855f7"
            emissiveIntensity={preset.neonBoost * 0.55}
            roughness={0.25}
            metalness={0.5}
          />
        </mesh>
        {/* DJ Console */}
        <mesh position={[0, 0.75, -5.2]}>
          <boxGeometry args={[4.2, 1.3, 1.4]} />
          <meshStandardMaterial color="#0f172a" emissive="#22d3ee" emissiveIntensity={preset.neonBoost * 0.45} />
        </mesh>
      </group>

      {/* Interactive Venue Beacons */}
      {VENUES.map((v) => (
        <group key={v.id} position={v.position}>
          <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[2.2, 2.7, 32]} />
            <meshBasicMaterial color={v.accent} transparent opacity={0.8} />
          </mesh>
          <mesh position={[0, 2.4, 0]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color={v.accent}
              emissive={v.accent}
              emissiveIntensity={1.5}
            />
          </mesh>
        </group>
      ))}

      {/* Instanced Palm Trees */}
      <instancedMesh ref={palmTrunkRef} args={[undefined, undefined, palmPositions.length]} castShadow={!isSoftwareGl}>
        <cylinderGeometry args={[0.16, 0.3, 6.8, 7]} />
        <meshStandardMaterial color="#5c4033" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={palmCrownRef} args={[undefined, undefined, palmPositions.length]} castShadow={!isSoftwareGl}>
        <sphereGeometry args={[0.72, 8, 8]} />
        <meshStandardMaterial roughness={0.72} />
      </instancedMesh>
      <instancedMesh
        ref={palmFrondRef}
        args={[undefined, undefined, palmPositions.length * 6]}
        castShadow={!isSoftwareGl}
      >
        <coneGeometry args={[0.48, 5.4, 5]} />
        <meshStandardMaterial color="#3f7d45" roughness={0.86} />
      </instancedMesh>

      {/* Instanced Neon Streetlamps */}
      <instancedMesh ref={lampPostRef} args={[undefined, undefined, lampPositions.length]}>
        <cylinderGeometry args={[0.09, 0.13, 5.2, 6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={lampBulbRef} args={[undefined, undefined, lampPositions.length]}>
        <sphereGeometry args={[0.25, 8, 8]} />
        <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={preset.neonBoost * 1.1} />
      </instancedMesh>
      <instancedMesh ref={lampPoolRef} args={[undefined, undefined, lampPositions.length]}>
        <circleGeometry args={[2.4, 20]} />
        <meshBasicMaterial
          color="#51d9f4"
          transparent
          opacity={timeOfDay === 'day' ? 0.025 : 0.09}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Atmospheric Coastal Particles */}
      <points ref={particlesRef} geometry={particleGeo}>
        <pointsMaterial
          color={timeOfDay === 'sunset' ? '#fbcfe8' : '#67e8f9'}
          size={0.35}
          transparent
          opacity={0.55}
          sizeAttenuation
        />
      </points>

      {/* Subtle District Sky Markers (only shown in active explore mode) */}
      {showDistrictLabels &&
        DISTRICTS.map((d) => (
          <SpriteLabel
            key={d.id}
            position={[d.center[0], 19, d.center[2]]}
            text={d.name}
            variant="district"
            worldHeight={2.6}
            depthTest={false}
            renderOrder={4}
          />
        ))}
    </group>
  );
}

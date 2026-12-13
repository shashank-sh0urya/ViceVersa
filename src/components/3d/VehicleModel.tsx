import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createContactShadowTexture } from '../../utils/proceduralTextures';
import type { VehicleSpec } from '../../types/game';

interface VehicleModelProps {
  spec: VehicleSpec;
  color: string;
  speed?: number;
  steerAngle?: number;
  hasDriver?: boolean;
  onClick?: () => void;
}

export function VehicleModel({
  spec,
  color,
  speed = 0,
  steerAngle = 0,
  hasDriver = false,
  onClick,
}: VehicleModelProps) {
  const wheelFL = useRef<THREE.Mesh>(null);
  const wheelFR = useRef<THREE.Mesh>(null);
  const wheelRL = useRef<THREE.Mesh>(null);
  const wheelRR = useRef<THREE.Mesh>(null);

  const shadowTex = useMemo(() => createContactShadowTexture(), []);
  const isMoto = spec.category === 'Motorcycle';
  const isSuv = spec.category === 'SUV';
  const isCabrio = spec.category === 'Convertible';
  const isSport = spec.category === 'Sports Car';

  useFrame((_state, delta) => {
    const spin = speed * delta * 2.4;
    [wheelFL.current, wheelFR.current, wheelRL.current, wheelRR.current].forEach((w) => {
      if (w) w.rotation.x += spin;
    });
    if (wheelFL.current) wheelFL.current.rotation.y = steerAngle * 0.45;
    if (wheelFR.current) wheelFR.current.rotation.y = steerAngle * 0.45;
  });

  if (isMoto) {
    return (
      <group
        onClick={(e) => {
          if (onClick) {
            e.stopPropagation();
            onClick();
          }
        }}
      >
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[1.4, 2.8]} />
          <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.55} />
        </mesh>
        {/* Front & Rear Wheels */}
        <mesh ref={wheelFL} position={[0, 0.34, 0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.18, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
        <mesh ref={wheelRL} position={[0, 0.34, -0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.22, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
        {/* Sculpted Frame & Tank */}
        <mesh position={[0, 0.68, 0]} castShadow>
          <boxGeometry args={[0.42, 0.42, 1.55]} />
          <meshPhysicalMaterial color={color} metalness={0.75} roughness={0.22} clearcoat={1} />
        </mesh>
        {/* Seat */}
        <mesh position={[0, 0.88, -0.25]}>
          <boxGeometry args={[0.38, 0.14, 0.72]} />
          <meshStandardMaterial color="#111827" roughness={0.75} />
        </mesh>
        {/* Handlebars & Headlight */}
        <mesh position={[0, 1.05, 0.56]}>
          <boxGeometry args={[0.72, 0.06, 0.08]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.84, 0.84]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={hasDriver ? 2.2 : 0.4} />
        </mesh>
      </group>
    );
  }

  const bodyH = isSuv ? 0.75 : isSport ? 0.5 : 0.58;
  const cabinH = isSuv ? 0.64 : isCabrio ? 0.25 : 0.48;
  const wheelY = isSuv ? 0.4 : 0.34;
  const wheelR = isSuv ? 0.4 : 0.34;
  const halfX = spec.width / 2 - 0.12;
  const halfZ = spec.length / 2 - 0.65;

  return (
    <group
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      {/* Contact Shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[spec.width + 1.1, spec.length + 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.55} />
      </mesh>

      {/* Primary Chassis */}
      <mesh position={[0, wheelY + bodyH / 2 - 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.width, bodyH, spec.length]} />
        <meshPhysicalMaterial color={color} metalness={0.82} roughness={0.22} clearcoat={1} clearcoatRoughness={0.1} />
      </mesh>

      {/* Cabin / Windshield */}
      {!isCabrio ? (
        <mesh position={[0, wheelY + bodyH + cabinH / 2 - 0.08, -0.15]} castShadow>
          <boxGeometry args={[spec.width * 0.84, cabinH, spec.length * 0.52]} />
          <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.12} />
        </mesh>
      ) : (
        <group>
          {/* Convertible Windshield */}
          <mesh position={[0, wheelY + bodyH + 0.18, 0.65]} rotation={[-0.45, 0, 0]}>
            <boxGeometry args={[spec.width * 0.84, 0.42, 0.07]} />
            <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.1} />
          </mesh>
          {/* Open Tan Interior Seats */}
          <mesh position={[-0.42, wheelY + bodyH + 0.04, -0.15]}>
            <boxGeometry args={[0.56, 0.28, 0.6]} />
            <meshStandardMaterial color="#b48a64" roughness={0.7} />
          </mesh>
          <mesh position={[0.42, wheelY + bodyH + 0.04, -0.15]}>
            <boxGeometry args={[0.56, 0.28, 0.6]} />
            <meshStandardMaterial color="#b48a64" roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* Sport Rear Wing */}
      {isSport && (
        <mesh position={[0, wheelY + bodyH + 0.24, -spec.length / 2 + 0.28]}>
          <boxGeometry args={[spec.width * 0.9, 0.08, 0.35]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.25} />
        </mesh>
      )}

      {/* Headlights */}
      <mesh position={[-spec.width * 0.32, wheelY + bodyH * 0.45, spec.length / 2 + 0.01]}>
        <boxGeometry args={[0.36, 0.14, 0.05]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={hasDriver ? 2.4 : 0.45} />
      </mesh>
      <mesh position={[spec.width * 0.32, wheelY + bodyH * 0.45, spec.length / 2 + 0.01]}>
        <boxGeometry args={[0.36, 0.14, 0.05]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={hasDriver ? 2.4 : 0.45} />
      </mesh>

      {/* Taillights */}
      <mesh position={[0, wheelY + bodyH * 0.55, -spec.length / 2 - 0.01]}>
        <boxGeometry args={[spec.width * 0.82, 0.12, 0.05]} />
        <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={hasDriver ? 2.0 : 0.5} />
      </mesh>

      {/* Subtle Neon Underglow */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[spec.width * 0.85, 0.04, spec.length * 0.78]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={hasDriver ? 1.5 : 0.25} />
      </mesh>

      {/* 4 Wheels */}
      <mesh ref={wheelFL} position={[-halfX, wheelY, halfZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[wheelR, wheelR, 0.28, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
      <mesh ref={wheelFR} position={[halfX, wheelY, halfZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[wheelR, wheelR, 0.28, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
      <mesh ref={wheelRL} position={[-halfX, wheelY, -halfZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[wheelR, wheelR, 0.28, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
      <mesh ref={wheelRR} position={[halfX, wheelY, -halfZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[wheelR, wheelR, 0.28, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
    </group>
  );
}

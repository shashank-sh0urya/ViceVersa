import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SpriteLabel } from './SpriteLabel';
import { createContactShadowTexture } from '../../utils/proceduralTextures';
import type { AnimState, AvatarConfig, PlayerStatus } from '../../types/game';

interface CharacterModelProps {
  avatar: AvatarConfig;
  animState: AnimState;
  activeEmote?: string | null;
  nameTag?: string;
  subLabel?: string;
  status?: PlayerStatus;
  isDemoNpc?: boolean;
  onClick?: () => void;
}

export function CharacterModel({
  avatar,
  animState,
  activeEmote,
  nameTag,
  subLabel,
  status = 'online',
  isDemoNpc = false,
  onClick,
}: CharacterModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const shadowTex = useMemo(() => createContactShadowTexture(), []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const isDriving = animState === 'drive';
    const isSitting = animState === 'sit';
    const isDancing = animState === 'dance' || activeEmote === 'dance';
    const isWaving = animState === 'wave' || activeEmote === 'wave';

    let legSwing = 0;
    let armSwing = 0;
    let bobY = 0;
    let torsoTilt = 0;
    let rightArmRaise = 0;
    let rightArmWave = 0;

    if (animState === 'walk') {
      legSwing = Math.sin(t * 7.5) * 0.55;
      armSwing = -Math.sin(t * 7.5) * 0.45;
      bobY = Math.abs(Math.sin(t * 7.5)) * 0.05;
      torsoTilt = 0.05;
    } else if (animState === 'run') {
      legSwing = Math.sin(t * 12.5) * 0.85;
      armSwing = -Math.sin(t * 12.5) * 0.8;
      bobY = Math.abs(Math.sin(t * 12.5)) * 0.09;
      torsoTilt = 0.14;
    } else if (animState === 'jump') {
      legSwing = 0.3;
      armSwing = -0.5;
      bobY = 0.12;
    } else if (isDancing) {
      bobY = Math.abs(Math.sin(t * 6.5)) * 0.08;
      legSwing = Math.sin(t * 6.5) * 0.25;
      armSwing = Math.cos(t * 6.5) * 0.65;
      rightArmRaise = 1.6 + Math.sin(t * 6.5) * 0.35;
      torsoTilt = Math.sin(t * 3.2) * 0.12;
    } else if (isWaving) {
      rightArmRaise = 2.4;
      rightArmWave = Math.sin(t * 9) * 0.45;
      bobY = Math.sin(t * 2.5) * 0.02;
    } else if (isSitting || isDriving) {
      bobY = -0.35;
      legSwing = -1.35;
    } else {
      // Idle breathing
      bobY = Math.sin(t * 2.1) * 0.018;
      armSwing = Math.sin(t * 2.1) * 0.03;
    }

    const dampSpeed = 14;
    if (bodyRef.current) {
      bodyRef.current.position.y = THREE.MathUtils.damp(bodyRef.current.position.y, bobY, dampSpeed, delta);
      bodyRef.current.rotation.x = THREE.MathUtils.damp(bodyRef.current.rotation.x, torsoTilt, dampSpeed, delta);
    }

    if (leftLegRef.current && rightLegRef.current) {
      const targetLeftLeg = isSitting || isDriving ? -1.35 : legSwing;
      const targetRightLeg = isSitting || isDriving ? -1.35 : -legSwing;
      leftLegRef.current.rotation.x = THREE.MathUtils.damp(leftLegRef.current.rotation.x, targetLeftLeg, dampSpeed, delta);
      rightLegRef.current.rotation.x = THREE.MathUtils.damp(rightLegRef.current.rotation.x, targetRightLeg, dampSpeed, delta);
    }

    if (leftArmRef.current && rightArmRef.current) {
      const targetLeftArm = isDriving ? -0.95 : armSwing;
      const targetRightArmX = isDriving ? -0.95 : rightArmRaise ? -rightArmRaise : -armSwing;
      leftArmRef.current.rotation.x = THREE.MathUtils.damp(leftArmRef.current.rotation.x, targetLeftArm, dampSpeed, delta);
      rightArmRef.current.rotation.x = THREE.MathUtils.damp(rightArmRef.current.rotation.x, targetRightArmX, dampSpeed, delta);
      rightArmRef.current.rotation.z = THREE.MathUtils.damp(rightArmRef.current.rotation.z, rightArmWave, dampSpeed, delta);
    }

    if (headRef.current) {
      const headTurn = isDancing ? Math.sin(t * 3.2) * 0.18 : Math.sin(t * 0.9) * 0.06;
      headRef.current.rotation.y = THREE.MathUtils.damp(headRef.current.rotation.y, headTurn, 8, delta);
    }
  });

  const shoulderWidth = avatar.gender === 'male' ? 0.24 : 0.19;
  const torsoWidth = avatar.gender === 'male' ? 0.36 : 0.3;
  const pantsColor = avatar.outfit === 'evening_silk' ? '#1e1b2e' : avatar.outfit === 'yacht_blazer' ? '#f1f5f9' : '#1e293b';

  return (
    <group
      ref={rootRef}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      {/* Contact Grounding Shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[1.1, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.5} />
      </mesh>

      <group ref={bodyRef}>
        {/* Left Leg (Pivot at hip y=0.82) */}
        <group ref={leftLegRef} position={[-0.1, 0.82, 0]}>
          <mesh position={[0, -0.35, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.52, 4, 8]} />
            <meshStandardMaterial color={pantsColor} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.74, 0.04]} castShadow>
            <boxGeometry args={[0.14, 0.12, 0.22]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
        </group>

        {/* Right Leg */}
        <group ref={rightLegRef} position={[0.1, 0.82, 0]}>
          <mesh position={[0, -0.35, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.52, 4, 8]} />
            <meshStandardMaterial color={pantsColor} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.74, 0.04]} castShadow>
            <boxGeometry args={[0.14, 0.12, 0.22]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
        </group>

        {/* Torso */}
        <mesh position={[0, 1.16, 0]} castShadow>
          <boxGeometry args={[torsoWidth, 0.62, 0.22]} />
          <meshStandardMaterial
            color={avatar.outfitColor}
            roughness={avatar.outfit === 'evening_silk' ? 0.28 : 0.62}
            metalness={avatar.outfit === 'neon_jacket' ? 0.25 : 0.05}
          />
        </mesh>

        {/* Outfit Neon Jacket Trim or Gold Chain */}
        {avatar.outfit === 'neon_jacket' && (
          <mesh position={[0, 1.16, 0.115]}>
            <boxGeometry args={[0.04, 0.58, 0.02]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.4} />
          </mesh>
        )}
        {avatar.accessory === 'gold_chain' && (
          <mesh position={[0, 1.4, 0.1]} rotation={[0.3, 0, 0]}>
            <torusGeometry args={[0.11, 0.018, 8, 20]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.18} />
          </mesh>
        )}

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-shoulderWidth - 0.03, 1.42, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <capsuleGeometry args={[0.058, 0.36, 4, 8]} />
            <meshStandardMaterial color={avatar.outfitColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.46, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={avatar.skinTone} roughness={0.65} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[shoulderWidth + 0.03, 1.42, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <capsuleGeometry args={[0.058, 0.36, 4, 8]} />
            <meshStandardMaterial color={avatar.outfitColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.46, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={avatar.skinTone} roughness={0.65} />
          </mesh>
        </group>

        {/* Head & Facial / Hair / Accessory Stack */}
        <group ref={headRef} position={[0, 1.66, 0]}>
          {/* Neck */}
          <mesh position={[0, -0.13, 0]}>
            <cylinderGeometry args={[0.06, 0.065, 0.14, 10]} />
            <meshStandardMaterial color={avatar.skinTone} roughness={0.65} />
          </mesh>
          {/* Head */}
          <mesh castShadow>
            <sphereGeometry args={[0.165, 16, 16]} />
            <meshStandardMaterial color={avatar.skinTone} roughness={0.62} />
          </mesh>

          {/* Eyes */}
          <mesh position={[-0.058, 0.025, 0.142]}>
            <sphereGeometry args={[0.02, 8, 8]} />
            <meshStandardMaterial color="#0f172a" roughness={0.2} />
          </mesh>
          <mesh position={[0.058, 0.025, 0.142]}>
            <sphereGeometry args={[0.02, 8, 8]} />
            <meshStandardMaterial color="#0f172a" roughness={0.2} />
          </mesh>

          {/* Hairstyle */}
          {avatar.hairStyle === 'waves' && (
            <group>
              <mesh position={[0, 0.05, -0.02]}>
                <sphereGeometry args={[0.175, 14, 14]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
              </mesh>
              <mesh position={[0, -0.08, -0.08]}>
                <boxGeometry args={[0.3, 0.24, 0.16]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
              </mesh>
            </group>
          )}
          {avatar.hairStyle === 'bob' && (
            <mesh position={[0, 0.04, -0.02]}>
              <sphereGeometry args={[0.178, 14, 14]} />
              <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
            </mesh>
          )}
          {avatar.hairStyle === 'pompadour' && (
            <group>
              <mesh position={[0, 0.12, 0.03]}>
                <boxGeometry args={[0.2, 0.12, 0.24]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.65} />
              </mesh>
              <mesh position={[0, 0.05, -0.04]}>
                <sphereGeometry args={[0.168, 12, 12]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
              </mesh>
            </group>
          )}
          {avatar.hairStyle === 'fade' && (
            <mesh position={[0, 0.07, -0.01]}>
              <cylinderGeometry args={[0.16, 0.165, 0.11, 14]} />
              <meshStandardMaterial color={avatar.hairColor} roughness={0.8} />
            </mesh>
          )}
          {avatar.hairStyle === 'ponytail' && (
            <group>
              <mesh position={[0, 0.06, -0.01]}>
                <sphereGeometry args={[0.172, 12, 12]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
              </mesh>
              <mesh position={[0, -0.02, -0.2]} rotation={[-0.4, 0, 0]}>
                <capsuleGeometry args={[0.055, 0.2, 4, 8]} />
                <meshStandardMaterial color={avatar.hairColor} roughness={0.7} />
              </mesh>
            </group>
          )}
          {avatar.hairStyle === 'afro' && (
            <mesh position={[0, 0.08, -0.02]}>
              <sphereGeometry args={[0.235, 16, 16]} />
              <meshStandardMaterial color={avatar.hairColor} roughness={0.88} />
            </mesh>
          )}

          {/* Accessories */}
          {avatar.accessory === 'aviators' && (
            <mesh position={[0, 0.028, 0.155]}>
              <boxGeometry args={[0.22, 0.055, 0.04]} />
              <meshStandardMaterial color="#020617" metalness={0.85} roughness={0.12} />
            </mesh>
          )}
          {avatar.accessory === 'neon_visor' && (
            <mesh position={[0, 0.03, 0.16]}>
              <boxGeometry args={[0.24, 0.055, 0.04]} />
              <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.6} />
            </mesh>
          )}
        </group>
      </group>

      {/* Name Tag */}
      {nameTag && (
        <SpriteLabel
          position={[0, 2.32, 0]}
          text={!isDemoNpc && status === 'idle' ? `${nameTag} (Idle)` : nameTag}
          subLabel={subLabel}
          variant={isDemoNpc ? 'npc' : 'player'}
          worldHeight={0.34}
        />
      )}
    </group>
  );
}

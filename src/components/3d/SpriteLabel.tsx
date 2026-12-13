import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

interface SpriteLabelProps {
  text: string;
  subLabel?: string;
  position: [number, number, number];
  variant?: 'player' | 'npc' | 'district';
  worldHeight?: number;
  depthTest?: boolean;
  renderOrder?: number;
}

export function SpriteLabel({
  text,
  subLabel,
  position,
  variant = 'player',
  worldHeight = 0.36,
  depthTest = true,
  renderOrder = 6,
}: SpriteLabelProps) {
  const { texture, aspect } = useMemo(() => {
    const dpr = 2;
    const fontSize = variant === 'district' ? 22 : 20;
    const subFontSize = 15;
    const fontFamily = variant === 'district'
      ? '"Oxanium", "Plus Jakarta Sans", sans-serif'
      : '"Plus Jakarta Sans", system-ui, sans-serif';

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d')!;
    mCtx.font = `600 ${fontSize}px ${fontFamily}`;
    const mainWidth = mCtx.measureText(text).width;

    let subWidth = 0;
    if (subLabel) {
      mCtx.font = `500 ${subFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      subWidth = mCtx.measureText(subLabel).width;
    }

    const padX = variant === 'district' ? 18 : 16;
    const padY = 10;
    const boxW = Math.max(64, Math.ceil(Math.max(mainWidth, subWidth) + padX * 2));
    const mainBoxH = fontSize + padY * 2;
    const subGap = subLabel ? 6 : 0;
    const subBoxH = subLabel ? subFontSize + 10 : 0;
    const totalH = mainBoxH + subGap + subBoxH;

    const canvas = document.createElement('canvas');
    canvas.width = boxW * dpr;
    canvas.height = totalH * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    // Main label card
    const bgFill =
      variant === 'npc'
        ? 'rgba(69, 26, 3, 0.88)'
        : variant === 'district'
          ? 'rgba(9, 13, 28, 0.78)'
          : 'rgba(8, 13, 28, 0.86)';
    const borderStroke =
      variant === 'npc'
        ? 'rgba(251, 191, 36, 0.55)'
        : variant === 'district'
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(34, 211, 238, 0.55)';
    const textFill =
      variant === 'npc'
        ? '#fde68a'
        : '#f1f5f9';

    const mainW = Math.ceil(mainWidth + padX * 2);
    const mainX = (boxW - mainW) / 2;
    const radius = 8;

    ctx.fillStyle = bgFill;
    ctx.beginPath();
    ctx.roundRect(mainX, 0.5, mainW, mainBoxH - 1, radius);
    ctx.fill();

    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(mainX + 0.5, 1, mainW - 1, mainBoxH - 2, radius);
    ctx.stroke();

    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = textFill;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, boxW / 2, mainBoxH / 2 + 1);

    if (subLabel) {
      const subW = Math.ceil(subWidth + 20);
      const subX = (boxW - subW) / 2;
      const subY = mainBoxH + subGap;
      ctx.fillStyle = 'rgba(8, 13, 28, 0.82)';
      ctx.beginPath();
      ctx.roundRect(subX, subY, subW, subBoxH, 6);
      ctx.fill();

      ctx.font = `500 ${subFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillStyle = '#f0abfc';
      ctx.fillText(subLabel, boxW / 2, subY + subBoxH / 2 + 0.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    return { texture: tex, aspect: boxW / totalH };
  }, [text, subLabel, variant]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  const height = subLabel ? worldHeight * 1.45 : worldHeight;
  const width = height * aspect;

  return (
    <sprite position={position} scale={[width, height, 1]} renderOrder={renderOrder}>
      <spriteMaterial
        map={texture}
        transparent
        depthWrite={false}
        depthTest={depthTest}
        toneMapped={false}
      />
    </sprite>
  );
}

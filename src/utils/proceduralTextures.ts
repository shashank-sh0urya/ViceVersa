import * as THREE from 'three';
import type { TimeOfDay } from '../types/game';

export function createSkyTexture(
  skyTop: string,
  horizon: string,
  timeOfDay: TimeOfDay,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const palettes: Record<TimeOfDay, { middle: string; glow: string; cloudAlpha: number }> = {
    sunrise: { middle: '#815b95', glow: '#ffc39e', cloudAlpha: 0.16 },
    day: { middle: '#4d91d0', glow: '#d9f3ff', cloudAlpha: 0.2 },
    sunset: { middle: '#66477f', glow: '#ffac91', cloudAlpha: 0.2 },
    night: { middle: '#111a3d', glow: '#382a5c', cloudAlpha: 0.08 },
  };
  const palette = palettes[timeOfDay];
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, skyTop);
  gradient.addColorStop(0.36, palette.middle);
  gradient.addColorStop(0.5, palette.glow);
  gradient.addColorStop(0.72, horizon);
  gradient.addColorStop(1, palette.glow);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const sunGlow = ctx.createRadialGradient(790, 265, 4, 790, 265, 190);
  sunGlow.addColorStop(0, timeOfDay === 'night' ? 'rgba(147,197,253,0.22)' : 'rgba(255,218,181,0.42)');
  sunGlow.addColorStop(1, 'rgba(255,218,181,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(580, 55, 420, 420);

  ctx.globalAlpha = palette.cloudAlpha;
  for (let i = 0; i < 22; i++) {
    const x = (i * 197 + 43) % canvas.width;
    const y = 105 + ((i * 67) % 170);
    const width = 90 + ((i * 31) % 110);
    const cloud = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
    cloud.addColorStop(0, 'rgba(255,255,255,0)');
    cloud.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(x, y, width / 2, 7 + (i % 5) * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (timeOfDay === 'night') {
    for (let i = 0; i < 130; i++) {
      const x = (i * 367 + 29) % canvas.width;
      const y = (i * 131 + 17) % 240;
      const alpha = 0.25 + (i % 5) * 0.12;
      ctx.fillStyle = `rgba(226,232,255,${alpha})`;
      ctx.fillRect(x, y, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createAsphaltTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b202d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Center dashed lane dividers
  ctx.fillStyle = '#eab308';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 34);
  }

  // Side crisp white edge lines
  ctx.fillStyle = 'rgba(226,232,240,0.65)';
  ctx.fillRect(14, 0, 5, 512);
  ctx.fillRect(493, 0, 5, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSidewalkTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#363d4e';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTexture(accentHex: string, maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151d2e';
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal floor bands & lit glass windows
  for (let row = 0; row < 16; row++) {
    const y = row * 32 + 6;
    for (let col = 0; col < 6; col++) {
      const x = col * 40 + 10;
      const lit = (row * 7 + col * 13) % 5 !== 0;
      if (lit) {
        const isWarm = (row + col) % 3 === 0;
        ctx.fillStyle = isWarm ? 'rgba(253, 224, 171, 0.72)' : 'rgba(125, 211, 252, 0.62)';
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      }
      ctx.fillRect(x, y, 26, 20);
    }
  }

  // Top neon trim bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 256, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWaterNormalTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const nx = Math.sin(u * 3 + v * 2) * 0.5 + 0.5;
      const ny = Math.cos(v * 4 - u * 2) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor(nx * 255);
      img.data[idx + 1] = Math.floor(ny * 255);
      img.data[idx + 2] = 255;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

import mgr1RawUrl from '../../image/Image_26F78551-B7EE-416C-B747-6E07FF4DEFF1.png?url';
import mgr2RawUrl from '../../image/Image_B963BA61-FDFA-4488-B701-CD6F87F105B8.png?url';

export type AbilityType = 'force_push' | 'standup_freeze' | 'budget_bribe' | 'scope_overdrive';

export interface CropBox {
  /** Normalized 0..1 coordinates on source image */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ManagerProfile {
  id: string;
  name: string;
  title: string;
  suitColor: string;
  secondaryColor: string;
  pantsColor: string;
  accentColor: string;
  gtaTint: string; // Iconic GTA V character switch filter color
  hairStyle: 'short_full' | 'bald_beard';
  sourceImageUrl?: string;
  portraitCrop?: CropBox;
  faceCrop?: CropBox;
  photoDataUrl?: string; // Custom user-uploaded override from Roster Studio
  spawnPos: [number, number];
  voicePitch: number;
  stats: {
    special: number; // 0..100
    authority: number;
    stamina: number;
    chaos: number;
  };
  ability: {
    type: AbilityType;
    name: string;
    cooldownSec: number;
  };
  catchphrases: string[];
}

export const STORAGE_KEY = 'gta_office_manager_roster_v4';

export const DEFAULT_MANAGERS: ManagerProfile[] = [
  {
    id: 'mgr-1',
    name: 'Web Lead',
    title: 'Web Team Manager & Lead',
    suitColor: '#e8e3d7', // Cream windbreaker body from photo
    secondaryColor: '#18181b', // Matte black shoulder yoke from photo
    pantsColor: '#556046', // Olive cargo pants from photo
    accentColor: '#38bdf8', // GTA V Electric Blue aura
    gtaTint: '#38bdf8',
    hairStyle: 'short_full',
    sourceImageUrl: mgr1RawUrl,
    portraitCrop: { x: 0.14, y: 0.275, w: 0.64, h: 0.38 },
    faceCrop: { x: 0.33, y: 0.34, w: 0.23, h: 0.135 },
    spawnPos: [-3.2, -5.8], // Standing right beside the 4-seat Web Team row!
    voicePitch: 0.94,
    stats: {
      special: 94,
      authority: 92,
      stamina: 88,
      chaos: 90,
    },
    ability: {
      type: 'force_push',
      name: 'git push --force',
      cooldownSec: 12,
    },
    catchphrases: [
      'Hemanth, Harshitha, Vidya, Ullas — hotfix incoming!',
      'Rain or shine, the Web Team ships today!',
      'Who broke production right before the demo?!',
    ],
  },
  {
    id: 'mgr-2',
    name: 'Sachin',
    title: 'Video Team Manager',
    suitColor: '#f4f7fb', // Crisp white shirt from photo
    secondaryColor: '#254b8a', // Cobalt brushstroke print accents from photo
    pantsColor: '#111c33', // Dark navy trousers from photo
    accentColor: '#f59e0b', // GTA V Amber/Gold aura
    gtaTint: '#f59e0b',
    hairStyle: 'bald_beard',
    sourceImageUrl: mgr2RawUrl,
    portraitCrop: { x: 0.05, y: 0.235, w: 0.74, h: 0.46 },
    faceCrop: { x: 0.285, y: 0.268, w: 0.245, h: 0.148 },
    spawnPos: [4.2, 6.2], // Standing by the Video Team ending cubicles!
    voicePitch: 0.85,
    stats: {
      special: 95,
      authority: 96,
      stamina: 84,
      chaos: 94,
    },
    ability: {
      type: 'standup_freeze',
      name: 'Render Freeze',
      cooldownSec: 14,
    },
    catchphrases: [
      'Chaitra, Anagha, Pramod, Prajwal — keep rendering!',
      'Video Team is locked in — zero dropped frames!',
      'Everybody freeze — exporting 4K master right now!',
    ],
  },
];

const wheelPortraitCache = new Map<string, string>();
const faceTextureCache = new Map<string, string>();

/**
 * Preloads & crops raw photos from the `image/` folder into GTA V stylized bust portraits
 * and tight 3D head faceplates (stripping away any mobile screenshot UI bars).
 */
export async function preloadManagerMedia(profiles: ManagerProfile[]): Promise<void> {
  await Promise.all(
    profiles.map(async (p) => {
      if (p.photoDataUrl) return;
      if (!p.sourceImageUrl) return;
      try {
        const img = await loadImage(p.sourceImageUrl);
        if (p.portraitCrop) {
          const bustUrl = renderGtaStylizedCrop(img, p.portraitCrop, 420, 480, p.gtaTint, true);
          wheelPortraitCache.set(p.id, bustUrl);
        }
        if (p.faceCrop) {
          const faceUrl = renderGtaStylizedCrop(img, p.faceCrop, 256, 256, p.gtaTint, false);
          faceTextureCache.set(p.id, faceUrl);
        }
      } catch {
        // Fallback avatar generator handles missing images gracefully
      }
    })
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function renderGtaStylizedCrop(
  img: HTMLImageElement,
  crop: CropBox,
  outW: number,
  outH: number,
  tintHex: string,
  addGtaPosterRim: boolean
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  const sx = crop.x * img.naturalWidth;
  const sy = crop.y * img.naturalHeight;
  const sw = crop.w * img.naturalWidth;
  const sh = crop.h * img.naturalHeight;

  // Center-cover fit into outW x outH so aspect ratio never stretches faces
  const srcAspect = sw / sh;
  const dstAspect = outW / outH;
  let rx = sx;
  let ry = sy;
  let rw = sw;
  let rh = sh;
  if (srcAspect > dstAspect) {
    rw = sh * dstAspect;
    rx = sx + (sw - rw) / 2;
  } else {
    rh = sw / dstAspect;
    ry = sy + (sh - rh) * 0.25;
  }

  // Pass 1: Smooth painterly base on offscreen buffer
  const work = document.createElement('canvas');
  work.width = outW;
  work.height = outH;
  const wctx = work.getContext('2d')!;
  wctx.filter = addGtaPosterRim
    ? 'blur(0.7px) contrast(1.22) saturate(1.38) brightness(1.04)'
    : 'blur(0.4px) contrast(1.18) saturate(1.28) brightness(1.05)';
  wctx.drawImage(img, rx, ry, rw, rh, 0, 0, outW, outH);
  wctx.filter = 'none';

  const srcData = wctx.getImageData(0, 0, outW, outH);
  const s = srcData.data;
  const outImg = ctx.createImageData(outW, outH);
  const d = outImg.data;

  // Parse GTA character tint RGB
  const tintR = parseInt(tintHex.slice(1, 3), 16) || 56;
  const tintG = parseInt(tintHex.slice(3, 5), 16) || 189;
  const tintB = parseInt(tintHex.slice(5, 7), 16) || 248;

  // Pass 2 & 3: GTA V Cel-Shaded Color Quantization + Sobel Comic Ink Outlines
  const lumAt = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(outW - 1, x));
    const cy = Math.max(0, Math.min(outH - 1, y));
    const i = (cy * outW + cx) * 4;
    return s[i] * 0.299 + s[i + 1] * 0.587 + s[i + 2] * 0.114;
  };

  const levels = addGtaPosterRim ? 6 : 8;
  const step = 255 / (levels - 1);

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const i = (y * outW + x) * 4;
      let r = s[i];
      let g = s[i + 1];
      let b = s[i + 2];

      // Posterize into clean GTA V cel-shaded color bands
      r = Math.round(r / step) * step;
      g = Math.round(g / step) * step;
      b = Math.round(b / step) * step;

      // Boost warm highlights & cool shadows
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      if (lum > 0.65) {
        r = Math.min(255, r + 14);
        g = Math.min(255, g + 8);
      } else if (lum < 0.28) {
        r = Math.max(8, r - 6);
        b = Math.min(255, b + 12);
      }

      // Sobel edge detection for crisp Rockstar-style dark ink outlines
      const gx =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x - 1, y) - lumAt(x - 1, y + 1) +
        lumAt(x + 1, y - 1) + 2 * lumAt(x + 1, y) + lumAt(x + 1, y + 1);
      const gy =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x, y - 1) - lumAt(x + 1, y - 1) +
        lumAt(x - 1, y + 1) + 2 * lumAt(x, y + 1) + lumAt(x + 1, y + 1);
      const edgeMag = Math.hypot(gx, gy);

      const edgeThresh = addGtaPosterRim ? 115 : 135;
      if (edgeMag > edgeThresh) {
        const inkAlpha = Math.min(0.88, (edgeMag - edgeThresh) / 140);
        r = Math.round(r * (1 - inkAlpha) + 12 * inkAlpha);
        g = Math.round(g * (1 - inkAlpha) + 14 * inkAlpha);
        b = Math.round(b * (1 - inkAlpha) + 22 * inkAlpha);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }

  ctx.putImageData(outImg, 0, 0);

  if (addGtaPosterRim) {
    // Pass 4: GTA V graphic diagonal rim highlight + halftone vignette
    const rimGrad = ctx.createLinearGradient(0, 0, outW, outH);
    rimGrad.addColorStop(0, `rgba(${tintR}, ${tintG}, ${tintB}, 0.26)`);
    rimGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(1, 'rgba(8, 12, 22, 0.72)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, outW, outH);

    // Subtle comic halftone dot texture in corners
    ctx.fillStyle = `rgba(${tintR}, ${tintG}, ${tintB}, 0.14)`;
    for (let dy = 8; dy < outH; dy += 12) {
      for (let dx = 8; dx < outW; dx += 12) {
        const edgeDist = Math.hypot((dx - outW / 2) / outW, (dy - outH / 2) / outH);
        if (edgeDist > 0.36) {
          ctx.beginPath();
          ctx.arc(dx, dy, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    const botGrad = ctx.createLinearGradient(0, outH * 0.58, 0, outH);
    botGrad.addColorStop(0, 'rgba(9, 13, 22, 0)');
    botGrad.addColorStop(1, 'rgba(9, 13, 22, 0.92)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 0, outW, outH);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

export function getManagerPortraitSrc(profile: ManagerProfile): string {
  if (profile.photoDataUrl && profile.photoDataUrl.length > 20) {
    return profile.photoDataUrl;
  }
  const preloaded = wheelPortraitCache.get(profile.id);
  if (preloaded) return preloaded;
  return generateFallbackPortrait(profile);
}

export function getManagerFaceSrc(profile: ManagerProfile): string {
  if (profile.photoDataUrl && profile.photoDataUrl.length > 20) {
    return profile.photoDataUrl;
  }
  const preloadedFace = faceTextureCache.get(profile.id);
  if (preloadedFace) return preloadedFace;
  return getManagerPortraitSrc(profile);
}

function generateFallbackPortrait(profile: ManagerProfile): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 260;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 240, 260);
  grad.addColorStop(0, profile.accentColor);
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 240, 260);

  ctx.fillStyle = profile.suitColor;
  ctx.beginPath();
  ctx.ellipse(120, 245, 92, 70, 0, Math.PI, 0, false);
  ctx.fill();

  ctx.fillStyle = '#e0ac69';
  ctx.beginPath();
  ctx.arc(120, 108, 52, 0, Math.PI * 2);
  ctx.fill();

  // Shades + beard
  ctx.fillStyle = '#090d16';
  ctx.fillRect(82, 92, 34, 18);
  ctx.fillRect(124, 92, 34, 18);
  ctx.fillRect(116, 97, 8, 5);

  ctx.fillStyle = '#1e1b18';
  ctx.beginPath();
  ctx.arc(120, 122, 46, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export async function cropFileToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d')!;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) * 0.25;
        ctx.drawImage(img, sx, Math.max(0, sy), minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export class RosterStore {
  public static load(): ManagerProfile[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_MANAGERS);
      const parsed = JSON.parse(raw) as ManagerProfile[];
      if (!Array.isArray(parsed) || parsed.length !== DEFAULT_MANAGERS.length) {
        return structuredClone(DEFAULT_MANAGERS);
      }
      return parsed.map((item, idx) => {
        const def = structuredClone(DEFAULT_MANAGERS[idx]);
        return {
          ...def,
          ...item,
          // Always preserve sourceImageUrl & smart crops from image/ folder
          sourceImageUrl: def.sourceImageUrl,
          portraitCrop: def.portraitCrop,
          faceCrop: def.faceCrop,
          stats: { ...def.stats, ...(item.stats || {}) },
          ability: { ...def.ability, ...(item.ability || {}) },
        };
      });
    } catch {
      return structuredClone(DEFAULT_MANAGERS);
    }
  }

  public static save(profiles: ManagerProfile[]): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  }

  public static reset(): ManagerProfile[] {
    localStorage.removeItem(STORAGE_KEY);
    return structuredClone(DEFAULT_MANAGERS);
  }
}

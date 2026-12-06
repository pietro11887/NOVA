import * as THREE from 'three';

export type Quality = 'low' | 'medium' | 'high';

export interface QualityPreset {
  pixelRatio: number; shadowMap: number; shadowSize: number; shadowRadius: number;
  ao: boolean; bloom: boolean; motionBlur: boolean; smaa: boolean;
  treeDensity: number; drawDistance: number; antialias: boolean; crowd: boolean;
}

export const PRESETS: Record<Quality, QualityPreset> = {
  low: { pixelRatio: 0.8, shadowMap: 1024, shadowSize: 45, shadowRadius: 2, ao: false, bloom: false, motionBlur: false, smaa: true, treeDensity: 0.35, drawDistance: 1800, antialias: false, crowd: false },
  medium: { pixelRatio: 1, shadowMap: 2048, shadowSize: 60, shadowRadius: 4, ao: true, bloom: true, motionBlur: true, smaa: true, treeDensity: 0.7, drawDistance: 2600, antialias: false, crowd: true },
  high: { pixelRatio: Math.min(devicePixelRatio, 1.5), shadowMap: 4096, shadowSize: 70, shadowRadius: 5, ao: true, bloom: true, motionBlur: true, smaa: true, treeDensity: 1, drawDistance: 3400, antialias: false, crowd: true },
};

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(innerWidth, innerHeight, false);
  return renderer;
}

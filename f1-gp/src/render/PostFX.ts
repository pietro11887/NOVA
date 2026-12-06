import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, Effect, EffectAttribute, BlendFunction,
  BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, SMAAEffect, SMAAPreset,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { QualityPreset } from './Renderer';

/**
 * Motion blur da camera: ricostruisce la posizione nel mondo dalla profondità e la riproietta con la
 * matrice del fotogramma precedente. Gli oggetti vicini alla camera (la vettura inquadrata) vengono esclusi.
 */
class CameraMotionBlur extends Effect {
  private prevVP = new THREE.Matrix4();
  private hasPrev = false;
  constructor() {
    super('CameraMotionBlur', /* glsl */ `
      uniform mat4 uProjInv;
      uniform mat4 uCamWorld;
      uniform mat4 uPrevVP;
      uniform float uStrength;
      uniform float uNear;
      vec3 worldAt(vec2 uv, float d) {
        vec4 ndc = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        vec4 vp = uProjInv * ndc; vp /= vp.w;
        return (uCamWorld * vp).xyz;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        float vz = -getViewZ(depth);
        float w = smoothstep(uNear, uNear * 2.4, vz);
        vec3 wp = worldAt(uv, min(depth, 0.99999));
        vec4 pc = uPrevVP * vec4(wp, 1.0);
        vec2 prevUv = pc.xy / pc.w * 0.5 + 0.5;
        vec2 vel = (uv - prevUv) * uStrength * w;
        float len = length(vel);
        if (len > 0.045) vel *= 0.045 / len;
        if (len < 0.0006) { outputColor = inputColor; return; }
        vec3 acc = inputColor.rgb; float tot = 1.0;
        for (int i = 1; i <= 8; i++) {
          vec2 suv = uv - vel * (float(i) / 8.0 - 0.25);
          float sd = readDepth(suv);
          float sw = smoothstep(uNear, uNear * 2.0, -getViewZ(sd));   // non trascinare la vettura sullo sfondo
          acc += texture2D(inputBuffer, suv).rgb * sw; tot += sw;
        }
        outputColor = vec4(acc / tot, inputColor.a);
      }`, {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ['uProjInv', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamWorld', new THREE.Uniform(new THREE.Matrix4())],
        ['uPrevVP', new THREE.Uniform(new THREE.Matrix4())],
        ['uStrength', new THREE.Uniform(0.5)],
        ['uNear', new THREE.Uniform(9)],
      ]),
    });
  }
  /** chiamare prima del render, con la camera aggiornata */
  updateCamera(cam: THREE.PerspectiveCamera, dt: number, amount: number) {
    const u = this.uniforms;
    u.get('uProjInv')!.value.copy(cam.projectionMatrixInverse);
    u.get('uCamWorld')!.value.copy(cam.matrixWorld);
    // il blur rappresenta un'esposizione di ~1/60 s indipendente dal frame rate
    u.get('uStrength')!.value = this.hasPrev ? amount * Math.min(2, (1 / 60) / Math.max(1e-3, dt)) : 0;
    u.get('uPrevVP')!.value.copy(this.prevVP);
  }
  storePrev(cam: THREE.PerspectiveCamera) {
    this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.hasPrev = true;
  }
}

/** Color grading: contrasto, saturazione, bilanciamento caldo/freddo (dopo il tone mapping). */
class ColorGrade extends Effect {
  constructor() {
    super('ColorGrade', /* glsl */ `
      uniform float uContrast; uniform float uSat; uniform vec3 uLift; uniform vec3 uGain;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        c = c * uGain + uLift * (1.0 - c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        c = (c - 0.5) * uContrast + 0.5;
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }`, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uContrast', new THREE.Uniform(1.06)],
        ['uSat', new THREE.Uniform(1.1)],
        ['uLift', new THREE.Uniform(new THREE.Vector3(0.012, 0.014, 0.022))],
        ['uGain', new THREE.Uniform(new THREE.Vector3(1.02, 1.0, 0.97))],
      ]),
    });
  }
}

export class PostFX {
  composer: EffectComposer;
  private blur: CameraMotionBlur | null = null;
  private ao: N8AOPostPass | null = null;
  blurAmount = 0;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private camera: THREE.PerspectiveCamera, p: QualityPreset) {
    renderer.toneMapping = THREE.NoToneMapping;
    const c = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer = c;
    const w = innerWidth, h = innerHeight;
    c.addPass(new RenderPass(scene, camera));
    if (p.ao) {
      const ao = new N8AOPostPass(scene, camera, w, h);
      ao.configuration.aoRadius = 1.6;
      ao.configuration.distanceFalloff = 0.6;
      ao.configuration.intensity = 2.2;
      ao.configuration.halfRes = true;
      ao.configuration.depthAwareUpsampling = true;
      ao.configuration.gammaCorrection = false;
      ao.setQualityMode('Low');
      this.ao = ao;
      c.addPass(ao);
    }
    if (p.motionBlur) {
      this.blur = new CameraMotionBlur();
      c.addPass(new EffectPass(camera, this.blur));
    }
    const fx: Effect[] = [];
    if (p.bloom) fx.push(new BloomEffect({ intensity: 0.6, luminanceThreshold: 3.2, luminanceSmoothing: 0.6, mipmapBlur: true, radius: 0.7 }));
    fx.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    fx.push(new ColorGrade());
    fx.push(new VignetteEffect({ offset: 0.3, darkness: 0.5, blendFunction: BlendFunction.NORMAL }));
    c.addPass(new EffectPass(camera, ...fx));
    if (p.smaa) c.addPass(new EffectPass(camera, new SMAAEffect({ preset: p.ao ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
  }

  setSize(w: number, h: number) { this.composer.setSize(w, h, false); }

  render(dt: number) {
    this.camera.updateMatrixWorld();
    if (this.blur) this.blur.updateCamera(this.camera, dt, this.blurAmount);
    this.composer.render(dt);
    if (this.blur) this.blur.storePrev(this.camera);
  }

  dispose() { this.composer.dispose(); this.ao = null; void this.renderer; }
}

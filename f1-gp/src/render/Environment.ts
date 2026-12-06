import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/** Cielo (HDRI di Poly Haven o cielo procedurale), sole con ombre morbide che seguono la vettura, nebbia. */
export class Environment {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sunDir: THREE.Vector3;
  private shadowSize = 70;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, sunDir: [number, number, number]) {
    this.sunDir = new THREE.Vector3(...sunDir).normalize();
    this.sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x4a5a32, 0.35);
    scene.add(this.hemi);
    scene.fog = new THREE.Fog(0xc4d3e2, 350, 2600);
  }

  setShadowQuality(mapSize: number, size: number, radius: number) {
    this.shadowSize = size;
    const s = this.sun.shadow;
    s.mapSize.set(mapSize, mapSize);
    s.radius = radius;
    s.blurSamples = 16;
    const cam = s.camera as THREE.OrthographicCamera;
    cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size;
    cam.near = 1; cam.far = 600;
    cam.updateProjectionMatrix();
    s.map?.dispose();
    (s as { map: THREE.WebGLRenderTarget | null }).map = null;
  }

  async load(hdriUrl: string | null) {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    if (hdriUrl) {
      try {
        const tex = await new HDRLoader().loadAsync(hdriUrl);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.environment = pmrem.fromEquirectangular(tex).texture;
        this.scene.background = tex;
        this.scene.backgroundIntensity = 1.0;
        this.scene.environmentIntensity = 0.8;
        pmrem.dispose();
        return true;
      } catch (e) {
        console.warn('HDRI non disponibile, cielo procedurale', e);
      }
    }
    const sky = new Sky();
    sky.scale.setScalar(10000);
    const u = sky.material.uniforms;
    u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(this.sunDir);
    const envScene = new THREE.Scene();
    envScene.add(sky.clone());
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.7;
    this.scene.add(sky);
    pmrem.dispose();
    return false;
  }

  /** l'ombra segue il punto di interesse (texel allineati per evitare lo sfarfallio) */
  follow(target: THREE.Vector3) {
    const cam = this.sun.shadow.camera;
    const texel = (this.shadowSize * 2) / this.sun.shadow.mapSize.x;
    const t = target.clone();
    t.x = Math.round(t.x / texel) * texel; t.z = Math.round(t.z / texel) * texel;
    this.sun.position.copy(t).addScaledVector(this.sunDir, 250);
    this.sun.target.position.copy(t);
    this.sun.target.updateMatrixWorld();
    cam.updateMatrixWorld();
  }
}

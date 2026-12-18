// La tempesta: cerchio sicuro che si restringe a fasi
import * as THREE from 'three';

// [attesa s, restringimento s, raggio finale, danno/s]
const PHASES = [
  [70, 50, 320, 1], [45, 40, 185, 2], [40, 35, 105, 4], [35, 30, 55, 6], [30, 25, 26, 8], [25, 25, 9, 10], [20, 30, 0, 12],
];

export class Storm {
  constructor(game) {
    this.game = game;
    this.center = new THREE.Vector2(0, 0); this.radius = 950;
    this.from = this.center.clone(); this.fromR = this.radius;
    this.next = this.center.clone(); this.nextR = this.radius;
    this.phase = -1; this.state = 'wait'; this.t = 0; this.dps = 1;
    this.pickNext();
    const geo = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true); geo.translate(0, 0.5, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
      uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 wp; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float time; varying vec2 vUv; varying vec3 wp;
        void main(){ float s = sin(vUv.x * 900. + wp.y * .15 - time * 2.) * .5 + .5; float s2 = sin(vUv.x * 2300. - wp.y * .4 + time * 3.) * .5 + .5;
        float a = .3 + s * .1 + s2 * .08; a *= smoothstep(400., 150., wp.y);
        float d = distance(wp, cameraPosition); a *= .45 + .55 * smoothstep(500., 60., d);
        gl_FragColor = vec4(mix(vec3(.45,.2,.85), vec3(.75,.45,1.), s2 * .5), a); }`,
    });
    this.wall = new THREE.Mesh(geo, this.mat); this.wall.renderOrder = 10;
    this.wall.position.y = -30; this.wall.scale.set(this.radius, 500, this.radius);
    game.scene.add(this.wall);
  }

  pickNext() {
    this.phase++;
    const P = PHASES[Math.min(this.phase, PHASES.length - 1)];
    this.wait = P[0]; this.shrink = P[1]; this.nextR = P[2]; this.nextDps = P[3];
    const W = this.game.world;
    // nuovo centro dentro il cerchio attuale, preferibilmente su terra
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Math.max(0, (this.phase === 0 ? 260 : this.radius - this.nextR));
      const x = this.center.x + Math.cos(a) * d, z = this.center.y + Math.sin(a) * d;
      this.next.set(x, z);
      if (W.terrain.height(x, z) > 2) break;
    }
    this.state = 'wait'; this.t = 0;
  }

  update(dt) {
    this.t += dt;
    if (this.phase >= PHASES.length) return;
    if (this.state === 'wait') {
      if (this.t >= this.wait) { this.state = 'shrink'; this.t = 0; this.from.copy(this.center); this.fromR = this.radius; this.dps = this.nextDps; this.game.hud.banner('La tempesta si sta restringendo!', '#c58bff'); this.game.audio.play('storm'); }
    } else {
      const k = Math.min(1, this.t / this.shrink);
      this.center.lerpVectors(this.from, this.next, k);
      this.radius = this.fromR + (this.nextR - this.fromR) * k;
      if (k >= 1) { if (this.phase < PHASES.length - 1) this.pickNext(); else this.phase = PHASES.length; }
    }
    this.mat.uniforms.time.value += dt;
    this.wall.position.x = this.center.x; this.wall.position.z = this.center.y;
    const r = Math.max(this.radius, 0.5);
    this.wall.scale.set(r, 500, r);
  }

  timeLeft() { return this.state === 'wait' ? this.wait - this.t : this.shrink - this.t; }
  outside(p) { return Math.hypot(p.x - this.center.x, p.z - this.center.y) > this.radius; }
  distIn(p) { return this.radius - Math.hypot(p.x - this.center.x, p.z - this.center.y); }
}

// Strumento di sviluppo: /viewer.html?m=models/cars/ferrari_hi.glb&yaw=30
import * as THREE from 'three';
import { loadGLB } from '../render/Assets';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x30343a);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(4, 8, 6); sun.castShadow = true; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x555555 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(10, 10, 0xff0000, 0x888888); scene.add(grid);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 500);
const gltf = await loadGLB(q.get('m') ?? 'models/cars/ferrari_hi.glb');
const obj = gltf.scene;
obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
scene.add(obj);
const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
let tris = 0; obj.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3; });
const names: string[] = []; obj.traverse((o) => { if (/^wheel_/.test(o.name)) names.push(o.name); });
document.getElementById('i')!.textContent = `size ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}  tris ${Math.round(tris)}  wheels ${names.length}`;
const yaw = (+(q.get('yaw') ?? 35) * Math.PI) / 180, R = Math.max(size.x, size.z) * 1.25 + 1;
cam.position.set(Math.sin(yaw) * R, size.y * 0.9 + 0.8, Math.cos(yaw) * R); cam.lookAt(0, size.y * 0.35, 0);
r.render(scene, cam);
(window as unknown as { ready: boolean }).ready = true;

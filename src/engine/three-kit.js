/**
 * three.js 公共工具：程序化贴图、几何辅助、水面材质。
 * 供各器物 build.js 复用，避免每件都重抄一遍。
 */
import * as THREE from 'three';

export function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

export function woodTexture(base = '#6b4a2c', dark = '#4a321c') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 220; i++) {
    g.strokeStyle = dark;
    g.globalAlpha = 0.05 + Math.random() * 0.14;
    g.lineWidth = 0.6 + Math.random() * 2.4;
    const x = Math.random() * 256;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 3.5, y);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function stoneTexture(base = '#8b8880', dark = '#5f5d57') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() > 0.5 ? dark : '#a8a49a';
    g.globalAlpha = 0.06 + Math.random() * 0.18;
    const r = Math.random() * 3.2 + 0.4;
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function groundTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#6b6355'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 90 + Math.random() * 70;
    g.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
    g.globalAlpha = 0.10 + Math.random() * 0.22;
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 2.6, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

/** 沿 Y 的杆件，长度 len，中心在 (0, len/2, 0)。 */
export function radialBar(len, w, t, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(box(w, len, t), mat);
  m.position.y = len / 2;
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return g;
}

/** 水面：滚动流纹 shader（WebGLRenderer 用）。 */
export function makeWater(opts = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0.3 },
    uColor: { value: new THREE.Color(opts.color ?? 0x4d7f8c) },
    uFoam: { value: new THREE.Color(opts.foam ?? 0xdfe9e6) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv; varying vec3 vW;
      uniform float uTime; uniform float uFlow;
      void main(){
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.z * 3.1 - uTime * 6.0 * (0.3 + uFlow)) * 0.010
             + sin(p.x * 5.7 + uTime * 3.4) * 0.005;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vW;
      uniform float uTime; uniform float uFlow; uniform vec3 uColor; uniform vec3 uFoam;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main(){
        vec2 p = vW.xz;
        float flow = uTime * (0.6 + 2.4 * uFlow);
        float n = noise(p * 2.2 - vec2(0.0, flow)) * 0.6 + noise(p * 5.5 - vec2(0.0, flow * 1.7)) * 0.4;
        float streak = smoothstep(0.55, 0.95, noise(p * vec2(3.0, 0.7) - vec2(0.0, flow * 1.2)));
        vec3 col = mix(uColor, uColor * 1.5, n);
        col = mix(col, uFoam, streak * 0.35 * uFlow);
        gl_FragColor = vec4(col, 0.80 + 0.18 * n);
      }`,
  });
  return { material, uniforms };
}

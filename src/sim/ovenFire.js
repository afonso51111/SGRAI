import * as THREE from 'three';

// partículas de fogo
export class OvenFire {
  constructor(origin, { count = 90, width = 0.4, normal = new THREE.Vector3(-1, 0, 0) } = {}) {
    this.origin = origin.clone();
    this.width = width;
    this.normal = normal;
    this.side = new THREE.Vector3(0, 1, 0).cross(normal).normalize();
    this.count = count;
    this.intensity = 0.35;

    // dados das partículas
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.vel = new Float32Array(count * 3);
    this.maxLife = new Float32Array(count);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    for (let i = 0; i < count; i++) this.spawn(i, Math.random());

    // shader das chamas
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSize: { value: 70 } },
      vertexShader:  `
        attribute float aLife;
        varying float vLife;
        uniform float uSize;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * (0.4 + 0.6 * aLife) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader:  `
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d) * vLife;
          vec3 col = mix(vec3(0.9, 0.15, 0.02), vec3(1.0, 0.8, 0.25), vLife);
          gl_FragColor = vec4(col * a * 1.6, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = 'ovenFireParticles';
  }

  // nascer partícula
  spawn(i, age = 0) {
    const s = (Math.random() - 0.5) * this.width;
    const p = this.origin.clone().addScaledVector(this.side, s).addScaledVector(this.normal, 0.02 + Math.random() * 0.03);
    this.pos.set([p.x, p.y + Math.random() * 0.05, p.z], i * 3);
    this.vel.set(
      [
        this.normal.x * 0.05 + (Math.random() - 0.5) * 0.04,
        0.25 + Math.random() * 0.3,
        this.normal.z * 0.05 + (Math.random() - 0.5) * 0.04,
      ],
      i * 3,
    );
    this.maxLife[i] = 0.5 + Math.random() * 0.6;
    this.life[i] = 1 - age;
  }

  // mover partículas
  update(dt) {
    const vis = Math.max(0.05, Math.min(1, this.intensity));
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt / this.maxLife[i];

      if (this.life[i] <= 0) this.spawn(i);
      const k = i / this.count < vis ? 1 : 0;
      this.pos[i * 3] += this.vel[i * 3] * dt * k;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt * (0.6 + this.intensity * 0.6);
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt * k;
      if (!k) this.life[i] = Math.min(this.life[i], 0.001);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aLife.needsUpdate = true;
  }
}

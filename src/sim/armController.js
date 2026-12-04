import * as THREE from 'three';
import { animate, progress, Easing } from './tweens.js';

// medidas do braço
const SHOULDER_H = 0.26;
const HEAD = 0.17;

// controlo do braço (IK)
export class ArmController {
  constructor(arm) {
    this.arm = arm;
    this.turret = arm.getObjectByName('turret');
    this.shoulder = arm.getObjectByName('shoulder');
    this.elbow = arm.getObjectByName('elbow');
    this.wrist = arm.getObjectByName('wrist');
    this.L1 = this.elbow.position.y;
    this.L2 = this.wrist.position.y;

    // pose inicial
    const a1 = this.shoulder.rotation.x;
    const a2 = this.elbow.rotation.x;
    const fwd = this.L1 * Math.sin(a1) + this.L2 * Math.sin(a1 + a2);
    const up = SHOULDER_H + this.L1 * Math.cos(a1) + this.L2 * Math.cos(a1 + a2) - HEAD;
    this.rest = { x: 0, z: fwd, h: up };
    this.pose = { ...this.rest };
  }

  // calcular ângulos (IK)
  apply() {
    const { x, z, h } = this.pose;
    const d = Math.hypot(x, z);
    const dy = h + HEAD - SHOULDER_H;
    const r = Math.min(Math.hypot(d, dy), this.L1 + this.L2 - 1e-4);
    const c2 = (r * r - this.L1 * this.L1 - this.L2 * this.L2) / (2 * this.L1 * this.L2);
    const a2 = Math.acos(THREE.MathUtils.clamp(c2, -1, 1));
    const a1 = Math.atan2(d, dy) - Math.atan2(this.L2 * Math.sin(a2), this.L1 + this.L2 * Math.cos(a2));
    this.turret.rotation.y = Math.atan2(x, z);
    this.shoulder.rotation.x = a1;
    this.elbow.rotation.x = a2;
    // bico sempre para baixo
    this.wrist.rotation.x = Math.PI - (a1 + a2);
  }

  // mover a ponta
  moveTo(target, ms, easing = Easing.Quadratic.InOut) {
    return animate(this.pose, target, ms, easing, () => this.apply());
  }

  // pôr o ingrediente
  async deposit(kind, radius, onProgress) {
    const c = this.rest.z;
    const low = this.rest.h - 0.07;
    await this.moveTo({ x: 0, z: c, h: low }, 350);

    // molho em espiral
    if (kind === 'sauce') {
      await progress(1100, (t) => {
        const r = radius * 0.75 * t;
        const a = t * Math.PI * 6;
        this.pose.x = Math.cos(a) * r;
        this.pose.z = c + Math.sin(a) * r;
        this.apply();
        onProgress(t);
      }, Easing.Sinusoidal.InOut);
    } else if (kind === 'cheese') {
      // queijo em zig-zag
      await progress(1000, (t) => {
        this.pose.x = Math.sin(t * Math.PI * 4) * radius * 0.7;
        this.pose.z = c + (t - 0.5) * radius * 1.2;
        this.apply();
        onProgress(t);
      });
    } else {

      // outros: três toques
      const spots = [[-0.5, -0.3], [0.45, 0.1], [-0.1, 0.5]];
      for (let i = 0; i < spots.length; i++) {
        const [sx, sz] = spots[i];
        await this.moveTo({ x: sx * radius, z: c + sz * radius, h: low + 0.03 }, 180);
        await this.moveTo({ h: low - 0.02 }, 120, Easing.Quadratic.In);
        onProgress((i + 1) / spots.length);
        await this.moveTo({ h: low + 0.03 }, 120, Easing.Quadratic.Out);
      }
    }
    onProgress(1);
    // voltar à posição
    await this.moveTo({ ...this.rest }, 400);
  }
}

import { Tween, Easing, Group } from 'three/addons/libs/tween.module.js';

// grupo de animações
export const tweens = new Group();
export { Easing };

// animar com Promise
export function animate(target, to, ms, easing = Easing.Quadratic.InOut, onUpdate) {
  return new Promise((resolve) => {
    const t = new Tween(target, tweens).to(to, ms).easing(easing).onComplete(resolve);
    if (onUpdate) t.onUpdate(onUpdate);
    t.start();
  });
}

// animar de 0 a 1
export function progress(ms, fn, easing = Easing.Linear.None) {
  const o = { t: 0 };
  return animate(o, { t: 1 }, ms, easing, () => fn(o.t));
}

// esperar um tempo
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

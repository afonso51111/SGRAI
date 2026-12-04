import * as THREE from 'three';
import { BUILDERS } from '../core/builders.js';
import { animate, progress, wait, Easing } from './tweens.js';
import { ArmController } from './armController.js';
import { OvenFire } from './ovenFire.js';
import { SIZES } from './orders.js';

const DEG = THREE.MathUtils.degToRad;

// linha de montagem (US8)
export class AssemblyLine {
  constructor({ scene, byId, mats, lights, queue, config }) {
    this.scene = scene;
    this.mats = mats;
    this.queue = queue;
    this.cfg = config;
    this.listeners = {};

    // peças a animar
    this.dispenser = byId[config.dispenser];
    this.hatchL = this.dispenser.getObjectByName('hatchLeft');
    this.hatchR = this.dispenser.getObjectByName('hatchRight');
    this.conveyor = byId[config.conveyor];
    this.belt = this.conveyor.getObjectByName('belt');
    this.rollers = [this.conveyor.getObjectByName('roller0'), this.conveyor.getObjectByName('roller1')];
    this.oven = byId[config.oven];
    this.ovenDoor = this.oven.getObjectByName('serviceDoor');
    this.arms = config.arms.map((a) => ({ ingredient: a.ingredient, ctrl: new ArmController(byId[a.id]) }));

    // luz e brilho do fogo
    this.fireLight = lights.find((l) => l.def.name === config.fireLight)?.light;
    this.fireLightBase = this.fireLight?.intensity ?? 0;
    this.fireMat = mats.get('fire');
    this.fireMatBase = this.fireMat.emissiveIntensity;

    // partículas do forno
    this.fire = new OvenFire(new THREE.Vector3(...config.fireOrigin), { width: 0.38 });
    scene.add(this.fire.points);

    // estações do tapete
    this.slots = new Array(config.slotX.length).fill(null);
    this.ovenPizza = null;
    this.running = false;
    this.time = 0;
  }

  // eventos
  on(name, fn) {
    (this.listeners[name] ??= []).push(fn);
  }

  emit(name, ...args) {
    (this.listeners[name] ?? []).forEach((fn) => fn(...args));
  }

  // pizzas na linha
  get pizzas() {
    return [...this.slots, this.ovenPizza, this.servedPizza].filter(Boolean);
  }

  // arrancar a linha
  start() {
    if (!this.running) this.run();
  }

  // ciclo principal
  async run() {
    this.running = true;
    this.emit('state', 'running');
    const last = this.slots.length - 1;

    while (!(this.queue.isEmpty() && this.slots.every((s) => !s) && !this.ovenPizza)) {

      // dispensador e braços
      const jobs = [];
      if (!this.slots[0] && !this.queue.isEmpty()) jobs.push(this.dropCrust(this.queue.dequeue()));
      this.arms.forEach((arm, i) => {
        const p = this.slots[i + 1];
        if (p && p.order.ingredients.includes(arm.ingredient) && !p.added.has(arm.ingredient)) {
          jobs.push(this.addIngredient(arm, p));
        }
      });
      await Promise.all(jobs);

      // entrar no forno
      if (this.slots[last]) {
        while (this.ovenPizza) await wait(50);
        await this.intoOven(this.slots[last]);
        this.slots[last] = null;
      }

      // avançar o tapete
      if (this.slots.some(Boolean)) await this.advance();
      else if (!jobs.length) await wait(50);
    }

    this.running = false;
    this.emit('state', 'idle');
  }

  // criar pizza
  createPizza(order) {
    const radius = SIZES[order.size].radius;
    const obj = BUILDERS.pizza(
      { radius, layers: order.ingredients, seed: Math.floor(Math.random() * 1e6) },
      (part, fallback) => this.mats.get(fallback),
    );
    obj.name = 'pizza';
    obj.rotation.y = Math.random() * Math.PI * 2;

    // massa só desta pizza
    const dough = this.mats.get('dough');
    const crustMat = dough.clone();
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material === dough) o.material = crustMat;
      }
    });

    // ingredientes escondidos
    for (const key of order.ingredients) this.revealLayer(obj, key, 0);

    const pizza = { order, obj, radius, crustMat, added: new Set(), status: 'A sair do dispensador' };
    obj.userData.pizza = pizza;

    // destaque especial (US10)
    if (order.type === 'special') {
      const gold = this.mats.get('highlightSpecial');
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.035, 0.012, 10, 48), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.012;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), gold);
      marker.scale.y = 1.6;
      marker.position.y = 0.28;
      marker.name = 'specialMarker';
      marker.castShadow = true;
      obj.add(ring, marker);
      pizza.marker = marker;
    }
    return pizza;
  }

  // mostrar ingrediente aos poucos
  revealLayer(obj, key, t) {
    const layer = obj.getObjectByName('layer_' + key);
    if (!layer) return;
    layer.children.forEach((c) => {
      if (c.isInstancedMesh) {
        c.userData.total ??= c.count;
        c.count = Math.round(c.userData.total * t);
      } else {
        const s = Math.max(0.001, t);
        c.scale.set(s, 1, s);
      }
    });
  }

  // dispensador larga massa
  async dropCrust(order) {
    const pizza = this.createPizza(order);
    const [px, , pz] = [this.cfg.slotX[0], 0, this.cfg.beltZ];
    pizza.obj.position.set(px, this.cfg.dropY, pz);
    this.scene.add(pizza.obj);
    this.emit('enter', pizza);

    await Promise.all([
      animate(this.hatchL.rotation, { z: -DEG(80) }, 220, Easing.Quadratic.Out),
      animate(this.hatchR.rotation, { z: DEG(80) }, 220, Easing.Quadratic.Out),
    ]);
    await animate(pizza.obj.position, { y: this.cfg.platformY }, 420, Easing.Bounce.Out);
    await Promise.all([
      animate(this.hatchL.rotation, { z: 0 }, 250),
      animate(this.hatchR.rotation, { z: 0 }, 250),
    ]);
    pizza.status = 'Na plataforma';
    this.slots[0] = pizza;
  }

  // braço põe ingrediente
  async addIngredient(arm, pizza) {
    const kind = arm.ingredient === 'sauce' || arm.ingredient === 'cheese' ? arm.ingredient : 'drop';
    await arm.ctrl.deposit(kind, pizza.radius, (t) => this.revealLayer(pizza.obj, arm.ingredient, t));
    pizza.added.add(arm.ingredient);
  }

  // tapete avança um passo
  async advance() {
    const xs = this.cfg.slotX;
    const moving = [];
    for (let i = this.slots.length - 2; i >= 0; i--) {
      const p = this.slots[i];
      if (!p) continue;
      moving.push({ p, x0: xs[i], x1: xs[i + 1], y0: p.obj.position.y, fromPlatform: i === 0 });
    }
    const step = xs[2] - xs[1];
    let last = 0;

    await progress(this.cfg.stepMs, (t) => {
      for (const m of moving) {
        m.p.obj.position.x = THREE.MathUtils.lerp(m.x0, m.x1, t);

        m.p.obj.position.y = m.fromPlatform
          ? THREE.MathUtils.lerp(m.y0, this.cfg.beltY, t) + Math.sin(t * Math.PI) * 0.03
          : this.cfg.beltY;
      }

      const dx = (t - last) * step;
      last = t;
      this.scrollBelt(dx);
    }, Easing.Quadratic.InOut);

    // passar à estação seguinte
    this.slots = [null, ...this.slots.slice(0, -1)];
    this.slots.forEach((p) => p && (p.status = 'No tapete'));
  }

  // textura e rolos
  scrollBelt(dx) {
    const mat = this.belt.material;
    const perMeter = (mat.map?.repeat.x ?? 1) / this.cfg.beltLength;
    for (const key of ['map', 'normalMap', 'roughnessMap']) {
      if (mat[key]) mat[key].offset.x -= dx * perMeter;
    }
    this.rollers.forEach((r) => r.rotateY(-dx / 0.07));
  }

  // pizza entra no forno
  async intoOven(pizza) {
    const [ox, oy, oz] = this.cfg.ovenInside;
    await animate(pizza.obj.position, { x: ox, y: oy, z: oz }, 900, Easing.Quadratic.InOut);
    this.ovenPizza = pizza;
    pizza.status = 'No forno (a cozer)';
    this.bake(pizza);
  }

  // cozer cinco segundos
  async bake(pizza) {
    this.emit('baking', pizza);
    const brown = new THREE.Color(this.cfg.bakedColor);
    const start = pizza.crustMat.color.clone();

    await progress(this.cfg.bakeSeconds * 1000, (t) => {
      pizza.crustMat.color.copy(start).lerp(brown, t);
      const flicker = 0.85 + 0.15 * Math.sin(performance.now() * 0.02) + 0.1 * Math.random();
      const boost = Math.sin(Math.min(t * 4, 1) * Math.PI / 2);
      this.fire.intensity = 0.35 + 0.65 * boost;
      if (this.fireLight) this.fireLight.intensity = this.fireLightBase * (1 + 1.5 * boost) * flicker;
      this.fireMat.emissiveIntensity = this.fireMatBase * (1 + 0.6 * boost) * flicker;
    });

    // sair pela porta
    await animate(this.ovenDoor.rotation, { y: -DEG(95) }, 450, Easing.Quadratic.Out);
    const [ex, ey, ez] = this.cfg.ovenExit;
    await animate(pizza.obj.position, { x: ex, y: ey, z: ez }, 800, Easing.Quadratic.InOut);
    this.ovenPizza = null;
    this.fire.intensity = 0.35;
    if (this.fireLight) this.fireLight.intensity = this.fireLightBase;
    this.fireMat.emissiveIntensity = this.fireMatBase;
    pizza.status = 'Pronta';
    this.servedPizza = pizza;
    // avisar pizza pronta
    this.emit('done', pizza);
    animate(this.ovenDoor.rotation, { y: 0 }, 500);

    // servir e remover
    await wait(this.cfg.servedAfterMs);
    await animate(pizza.obj.scale, { x: 0.01, y: 0.01, z: 0.01 }, 400, Easing.Back.In);
    this.scene.remove(pizza.obj);
    if (this.servedPizza === pizza) this.servedPizza = null;

    // libertar memória
    pizza.obj.traverse((o) => o.geometry?.dispose());
    pizza.crustMat.dispose();
    this.emit('removed', pizza);
  }

  // atualizar cada frame
  update(dt) {
    this.fire.update(dt);
    this.time += dt;

    for (const p of this.pizzas) {
      if (!p.marker) continue;
      p.marker.rotation.y += dt * 2;
      p.marker.position.y = 0.28 + Math.sin(this.time * 3) * 0.025;
    }
  }
}

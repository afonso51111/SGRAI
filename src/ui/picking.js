import * as THREE from 'three';
import { INGREDIENTS, SIZES } from '../sim/orders.js';

const LABEL = Object.fromEntries(INGREDIENTS.map((i) => [i.key, i.label]));

// picking das pizzas (US11)
export class PizzaPicker {
  constructor({ camera, domElement, line, ringMaterial }) {
    this.camera = camera;
    this.dom = domElement;
    this.line = line;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.hovered = null;
    this.mouseInside = false;

    // anel de destaque
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 10, 48), ringMaterial);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.name = 'hoverRing';

    // quadro flutuante
    this.tip = document.createElement('div');
    this.tip.id = 'pizzaTooltip';
    document.body.appendChild(this.tip);

    // posição do rato
    domElement.addEventListener('pointermove', (e) => {
      this.mouseInside = true;
      this.clientX = e.clientX;
      this.clientY = e.clientY;
      this.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    });
    domElement.addEventListener('pointerleave', () => {
      this.mouseInside = false;
      this.setHovered(null);
    });
  }

  // raycast cada frame
  update() {
    if (!this.mouseInside) return;
    const objs = this.line.pizzas.map((p) => p.obj);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(objs, true)[0];
    let pizza = null;
    for (let o = hit?.object; o; o = o.parent) {
      if (o.userData.pizza) {
        pizza = o.userData.pizza;
        break;
      }
    }
    this.setHovered(pizza);
    if (pizza) this.showTip(pizza);
  }

  // destacar pizza
  setHovered(pizza) {
    if (pizza === this.hovered) return;
    if (this.hovered) this.hovered.obj.remove(this.ring);
    this.hovered = pizza;
    if (pizza) {

      this.ring.scale.setScalar(pizza.radius + 0.02);
      this.ring.position.y = 0.012;
      pizza.obj.add(this.ring);
    } else {
      this.tip.style.display = 'none';
    }
  }

  // mostrar informação
  showTip(pizza) {
    const o = pizza.order;
    const type = o.type === 'special' ? 'Especial' : 'Normal';
    const id = o.type === 'regular' ? `<div><b>Encomenda:</b> #${o.id}</div>` : '';
    const items = o.ingredients.map((k) => `<li>${LABEL[k]}</li>`).join('');
    this.tip.innerHTML = `
      <div class="tt-type ${o.type}">${type}</div>
      ${id}
      <div><b>Tamanho:</b> ${SIZES[o.size].label}</div>
      <div><b>Estado:</b> ${pizza.status ?? '—'}</div>
      <div><b>Ingredientes:</b></div><ul>${items}</ul>`;
    this.tip.style.display = 'block';
    this.tip.style.left = `${this.clientX + 16}px`;
    this.tip.style.top = `${this.clientY + 16}px`;
  }
}

import * as THREE from 'three';

// aviso pizza pronta (US12)
export class Notifier {
  constructor(renderer, { durationMs = 3000 } = {}) {
    this.renderer = renderer;
    this.durationMs = durationMs;

    // HTML do aviso
    this.el = document.createElement('div');
    this.el.id = 'notification';
    this.el.innerHTML = '<img alt="Pizza pronta" /><div class="nt-text"></div>';
    document.body.appendChild(this.el);
    this.img = this.el.querySelector('img');
    this.text = this.el.querySelector('.nt-text');

    // cena da fotografia
    this.size = 256;
    this.rt = new THREE.WebGLRenderTarget(this.size, this.size);
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.photoScene = new THREE.Scene();
    this.photoScene.add(new THREE.HemisphereLight('#fff8ee', '#553322', 2.2));
    const key = new THREE.DirectionalLight('#ffffff', 2);
    key.position.set(0.3, 1, 0.4);
    this.photoScene.add(key);
    this.photoCam = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = this.size;
  }

  // fotografar a pizza
  photo(pizza) {

    // evitar referência circular
    const saved = pizza.obj.userData;
    pizza.obj.userData = {};
    const clone = pizza.obj.clone(true);
    pizza.obj.userData = saved;
    clone.position.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.getObjectByName('hoverRing')?.removeFromParent();
    this.photoScene.add(clone);
    const d = pizza.radius * 3.4;
    this.photoCam.position.set(0, d, d * 0.55);
    this.photoCam.lookAt(0, 0, 0);

    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevClear = r.getClearAlpha();
    r.setClearAlpha(0);
    // renderizar para textura
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.photoScene, this.photoCam);
    const px = new Uint8Array(this.size * this.size * 4);
    r.readRenderTargetPixels(this.rt, 0, 0, this.size, this.size, px);
    r.setRenderTarget(prevTarget);
    r.setClearAlpha(prevClear);
    this.photoScene.remove(clone);

    // virar e converter
    const ctx = this.canvas.getContext('2d');
    const img = ctx.createImageData(this.size, this.size);
    const row = this.size * 4;
    for (let y = 0; y < this.size; y++) img.data.set(px.subarray((this.size - 1 - y) * row, (this.size - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    return this.canvas.toDataURL('image/png');
  }

  // mostrar três segundos
  show(pizza) {
    const o = pizza.order;
    this.img.src = this.photo(pizza);
    this.text.innerHTML =
      o.type === 'special'
        ? '<b>Pizza pronta!</b><br />Encomenda <span class="special">especial</span>'
        : `<b>Pizza pronta!</b><br />Encomenda normal #${o.id}`;
    this.el.classList.toggle('special', o.type === 'special');
    this.el.classList.add('visible');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.el.classList.remove('visible'), this.durationMs);
  }
}

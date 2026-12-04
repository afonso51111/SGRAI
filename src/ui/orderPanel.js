import { INGREDIENTS, SIZES, Order } from '../sim/orders.js';

// painel especial (US9/US10)
export class OrderPanel {
  constructor({ onSpecialOrder }) {
    this.onSpecialOrder = onSpecialOrder;
    this.selected = new Set();
    this.size = 'M';
    this.busy = false;

    // HTML do painel
    const el = document.createElement('div');
    el.id = 'orderPanel';
    el.innerHTML = `
      <div class="op-title">Encomenda especial</div>
      <div class="op-row op-ingredients"></div>
      <div class="op-row op-sizes"></div>
      <button class="op-special" type="button">Special Order!</button>
      <div class="op-hint"></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.hint = el.querySelector('.op-hint');

    // botões dos ingredientes
    this.ingButtons = INGREDIENTS.map(({ key, label }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'op-ing';
      b.textContent = label;
      b.addEventListener('click', () => this.toggle(key, b));
      el.querySelector('.op-ingredients').appendChild(b);
      return b;
    });

    // botões do tamanho
    this.sizeButtons = Object.entries(SIZES).map(([key, { label }]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'op-size' + (key === this.size ? ' selected' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        if (this.busy) return;
        this.size = key;
        this.sizeButtons.forEach((s) => s.classList.toggle('selected', s === b));
      });
      el.querySelector('.op-sizes').appendChild(b);
      return b;
    });

    // botão Special Order
    this.specialButton = el.querySelector('.op-special');
    this.specialButton.addEventListener('click', () => this.submit());

    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  // selecionar ingrediente
  toggle(key, button) {
    if (this.busy) return;
    if (this.selected.has(key)) this.selected.delete(key);
    else this.selected.add(key);
    button.classList.toggle('selected', this.selected.has(key));
    this.hint.textContent = '';
  }

  // enviar encomenda especial
  submit() {
    if (this.busy) return;
    if (this.selected.size === 0) {
      this.hint.textContent = 'Escolhe pelo menos um ingrediente.';
      return;
    }

    const ingredients = INGREDIENTS.map((i) => i.key).filter((k) => this.selected.has(k));
    const order = new Order('special', this.size, ingredients);
    this.busy = true;
    this.el.classList.add('busy');
    // botão acende
    this.specialButton.classList.add('active');
    this.specialButton.textContent = 'Special Order! (a preparar…)';
    this.hint.textContent = '';
    this.onSpecialOrder(order);
  }

  // voltar ao normal
  reset() {
    this.busy = false;
    this.selected.clear();
    this.el.classList.remove('busy');
    this.ingButtons.forEach((b) => b.classList.remove('selected'));
    this.specialButton.classList.remove('active');
    this.specialButton.textContent = 'Special Order!';
  }
}

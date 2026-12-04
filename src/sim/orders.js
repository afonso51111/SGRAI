// ingredientes
export const INGREDIENTS = [
  { key: 'sauce', label: 'Molho de tomate' },
  { key: 'cheese', label: 'Mozzarella' },
  { key: 'ham', label: 'Fiambre' },
  { key: 'mushroom', label: 'Cogumelos' },
  { key: 'olive', label: 'Azeitonas' },
  { key: 'basil', label: 'Manjericão' },
];

// tamanhos (raio)
export const SIZES = {
  S: { label: 'Pequena', radius: 0.15 },
  M: { label: 'Média', radius: 0.18 },
  L: { label: 'Grande', radius: 0.21 },
};

let nextId = 1;

// encomenda
export class Order {
  constructor(type, size, ingredients) {
    this.type = type;
    this.id = type === 'regular' ? nextId++ : null;
    this.size = size;
    this.ingredients = ingredients;
    this.createdAt = Date.now();
  }

  get label() {
    return this.type === 'special' ? 'Encomenda especial' : `Encomenda #${this.id}`;
  }
}

// encomenda aleatória (P)
export function randomOrder() {

  const chance = { sauce: 0.85, cheese: 0.75, ham: 0.45, mushroom: 0.45, olive: 0.4, basil: 0.4 };
  let ingredients = INGREDIENTS.map((i) => i.key).filter((k) => Math.random() < chance[k]);
  if (ingredients.length === 0) ingredients = ['sauce'];
  const sizes = Object.keys(SIZES);
  const size = sizes[Math.floor(Math.random() * sizes.length)];
  return new Order('regular', size, ingredients);
}

// fila FIFO
export class OrderQueue {
  constructor() {
    this.items = [];
    this.listeners = [];
  }

  // pôr na fila
  enqueue(order) {
    this.items.push(order);
    this.changed();
  }

  // tirar da fila
  dequeue() {
    const o = this.items.shift();
    this.changed();
    return o;
  }

  get size() {
    return this.items.length;
  }

  isEmpty() {
    return this.items.length === 0;
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  changed() {
    this.listeners.forEach((fn) => fn(this));
  }
}

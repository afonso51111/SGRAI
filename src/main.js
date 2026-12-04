import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MaterialLibrary } from './core/materials.js';
import { buildKitchen } from './core/kitchen.js';
import { buildLights } from './core/lights.js';
import { createLightsGui } from './core/lightsGui.js';
import { createCamera } from './core/cameraControls.js';
import { OrderQueue, randomOrder } from './sim/orders.js';
import { AssemblyLine } from './sim/assemblyLine.js';
import { tweens } from './sim/tweens.js';
import { OrderPanel } from './ui/orderPanel.js';
import { PizzaPicker } from './ui/picking.js';
import { Notifier } from './ui/notifications.js';

// caminho do JSON
const BASE = import.meta.env.BASE_URL;
const LAYOUT_URL = BASE + 'data/kitchen.json';

// arranque da aplicação
async function main() {

  // renderer e sombras
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  // ler o kitchen.json
  const layout = await (await fetch(LAYOUT_URL)).json();

  // cena e fundo
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(layout.scene?.background ?? '#1b1b1f');

  // reflexos dos metais
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = layout.scene?.environmentIntensity ?? 0.3;

  // materiais e texturas
  const mats = new MaterialLibrary(layout.materials, renderer, BASE);
  await mats.preload();

  // construir a cozinha
  const { kitchen, byId } = await buildKitchen(layout, mats, BASE);
  scene.add(kitchen);

  // luzes
  const lights = buildLights(layout.lights, scene);

  // painel das luzes
  createLightsGui(lights);

  // câmara e rato
  const { camera, controls } = createCamera(layout.camera, layout.kitchen, renderer.domElement);

  // ajustar ao redimensionar
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // fila e linha (US8)
  const queue = new OrderQueue();
  const line = new AssemblyLine({ scene, byId, mats, lights, queue, config: layout.assemblyLine });

  // estado no ecrã
  const status = document.getElementById('status');
  const showStatus = () => {
    const state = line.running ? 'a trabalhar' : 'parada';
    status.innerHTML = `<b>Linha:</b> ${state} &nbsp;|&nbsp; <b>Fila:</b> ${queue.size} encomenda(s)`;
  };
  queue.onChange(showStatus);
  line.on('state', showStatus);
  showStatus();

  // tecla P: encomenda
  addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') {
      queue.enqueue(randomOrder());
      line.start();
    }
  });

  // encomenda especial (US9/US10)
  const panel = new OrderPanel({
    onSpecialOrder: (order) => {
      queue.enqueue(order);
      line.start();
    },
  });

  // picking das pizzas (US11)
  const picker = new PizzaPicker({ camera, domElement: renderer.domElement, line, ringMaterial: mats.get('highlightHover') });

  // aviso pizza pronta (US12)
  const notifier = new Notifier(renderer);
  line.on('done', (pizza) => {
    notifier.show(pizza);
    if (pizza.order.type === 'special') panel.reset();
  });

  // acesso pela consola
  window.app = { scene, camera, controls, renderer, byId, mats, lights, queue, line, panel, picker, notifier };

  // esconder carregamento
  document.getElementById('loading').classList.add('hidden');

  // ciclo de render
  let lastTime = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    controls.update();

    // atualizar animações
    tweens.update();
    line.update(dt);
    picker.update();
    renderer.render(scene, camera);
  });
}

// mostrar erro
main().catch((err) => {
  console.error(err);
  document.getElementById('loading').textContent = 'Erro ao carregar a cozinha — ver consola (F12).';
});

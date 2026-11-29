import { App } from './src/js/App.js';

try {
  const app = new App();
  document.getElementById('canvas-container')?.appendChild(app.getSceneManager().getRenderer().domElement);
  window.addEventListener('beforeunload', () => app.dispose());
} catch (error) {
  console.error('Не удалось запустить 3D-сцену:', error);
  document.getElementById('ui')?.setAttribute('hidden', '');
  document.getElementById('scene-startup-error')?.removeAttribute('hidden');
}

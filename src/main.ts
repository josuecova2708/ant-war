import './ui/styles.css';
import { App } from './ui/app.ts';

const ui = document.getElementById('ui')!;
document.fonts.ready.then(() => {
  try {
    const app = new App(document.getElementById('gl') as HTMLCanvasElement, ui);
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { hj: App }).hj = app;
  } catch (e) {
    ui.innerHTML = `<div class="fail"><div><h1>No se pudo iniciar el juego</h1><p style="margin-top:12px">Hojarasca necesita WebGL2. Prueba con una versión reciente de Chrome, Edge, Firefox o Safari y activa la aceleración por hardware.</p></div></div>`;
    if (!(e instanceof Error) || e.message !== 'webgl2') throw e;
  }
});

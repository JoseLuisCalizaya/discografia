import '@/styles/main.css';
import { startApp } from '@/app/app.js';

const root = document.querySelector('#app');

if (!root) {
  throw new Error('No se encontró el elemento #app en index.html');
}

startApp(root);

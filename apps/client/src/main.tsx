import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './style.css';
import { installUiSounds } from './game/ui-sounds';
const root = document.getElementById('root');
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');
installUiSounds();
createRoot(root).render(<App />);
import './home-menu.css';

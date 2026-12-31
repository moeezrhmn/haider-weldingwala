import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './Theme.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// after a new deploy the old page files are gone: reload once to get the new ones
window.addEventListener("vite:preloadError", (e) => {
  if (sessionStorage.getItem("reloadedForUpdate")) return;
  sessionStorage.setItem("reloadedForUpdate", "1");
  e.preventDefault();
  window.location.reload();
});

import React from 'react';

class StartupErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('HR Manager startup/render error:', error); }
  render() {
    if (this.state.error) return <div style={{minHeight:'100vh',padding:'28px',boxSizing:'border-box',background:'#f5f6fa',color:'#172033',fontFamily:'system-ui,sans-serif'}}><h2>HR Daily Report Manager could not start</h2><p>The app hit an error while opening. Please update Android System WebView / Chrome and share this error with support.</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:'14px',background:'#fff',borderRadius:'10px'}}>{String(this.state.error?.stack || this.state.error)}</pre></div>;
    return this.props.children;
  }
}
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.error('Offline service worker registration failed.', error);
    });
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode><StartupErrorBoundary><App /></StartupErrorBoundary></React.StrictMode>
);

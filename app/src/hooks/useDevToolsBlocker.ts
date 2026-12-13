import { useEffect } from 'react';

export function useDevToolsBlocker() {
  useEffect(() => {
    // Check for query parameters first
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('dev') === 'true') {
      localStorage.setItem('lim_owner_bypass', 'true');
      alert('Owner bypass enabled. DevTools blocking is disabled for this system.');
      // Strip query parameters to make URL clean
      window.location.href = window.location.origin + window.location.pathname;
      return;
    }
    
    if (urlParams.get('dev') === 'false') {
      localStorage.removeItem('lim_owner_bypass');
      alert('Owner bypass disabled. DevTools blocking is now active.');
      window.location.href = window.location.origin + window.location.pathname;
      return;
    }

    const isOwner = localStorage.getItem('lim_owner_bypass') === 'true';
    if (isOwner) return;

    // 1. Disable Right Click Context Menu
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    // 2. Disable Common Inspect & Save/Source Shortcuts (Windows/Linux + macOS)
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase();

      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + Shift + I / J / C / K (Inspect, Console, Element Picker, Firefox Console)
      if (e.ctrlKey && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // macOS: Cmd + Option + I / J / C / K / U
      if (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 'u')) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl/Cmd + U (View Source) or Ctrl/Cmd + S (Save Page)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (key === 'u' || key === 's')) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    // 3. DevTools Detection & Infinite debugger loop
    let devtoolsInterval: number | any;

    const startDebuggerLoop = () => {
      devtoolsInterval = setInterval(() => {
        const startTime = performance.now();
        // eslint-disable-next-line no-debugger
        debugger;
        const endTime = performance.now();

        if (endTime - startTime > 100) {
          console.clear();
          document.body.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100vh;background:#000;color:#fff;font-family:sans-serif;font-size:1.5rem;text-align:center;padding:20px;">Developer console access is disabled.</div>';
        }
      }, 400);
    };

    document.addEventListener('contextmenu', handleContextMenu, { capture: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });

    startDebuggerLoop();

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      if (devtoolsInterval) clearInterval(devtoolsInterval);
    };
  }, []);
}

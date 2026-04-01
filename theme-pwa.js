// Theme Toggle Logic
document.addEventListener('DOMContentLoaded', () => {
  const themeToggleBtns = document.querySelectorAll('#themeToggleBtn');
  
  function updateThemeUI() {
    const isDark = document.documentElement.classList.contains('dark-theme');
    themeToggleBtns.forEach(btn => {
      btn.textContent = isDark ? '☀️' : '🌙';
    });
    // Update PWA theme color meta tag
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0f172a' : '#f8fafc');
  }

  themeToggleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      document.documentElement.classList.toggle('dark-theme');
      const isDark = document.documentElement.classList.contains('dark-theme');
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
      updateThemeUI();
    });
  });

  updateThemeUI();

  // PWA Service Worker Registration
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(err => console.log('SW registration failed: ', err));
    });
  }

  // PWA Installation prompt logic
  let deferredPrompt;
  const installBtns = document.querySelectorAll('#installAppBtn');

  window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent the mini-infobar from appearing on mobile
    e.preventDefault();
    // Stash the event so it can be triggered later.
    deferredPrompt = e;
    // Update UI notify the user they can install the PWA
    installBtns.forEach(btn => btn.style.display = 'inline-block');
  });

  installBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      if (deferredPrompt) {
        // Show the install prompt
        deferredPrompt.prompt();
        // Wait for the user to respond to the prompt
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          installBtns.forEach(b => b.style.display = 'none');
        }
        deferredPrompt = null;
      }
    });
  });

  window.addEventListener('appinstalled', () => {
    installBtns.forEach(b => b.style.display = 'none');
    deferredPrompt = null;
  });
});

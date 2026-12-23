// Apply the saved theme before the first paint (no flash of the wrong colours).
try {
  var t = JSON.parse(localStorage.getItem('upimesh-theme') || '{}').state?.theme
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
} catch (e) {}

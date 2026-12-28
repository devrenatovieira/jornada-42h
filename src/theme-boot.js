// Executado de forma síncrona no <head> para aplicar o tema e o fundo antes da primeira pintura.
(function () {
  try {
    var pref = JSON.parse(localStorage.getItem('j42h:theme') || '"system"');
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.backdrop = localStorage.getItem('j42h:background') || 'manaus';
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();

function setLang(lang) {
  var isEn = lang === 'en';
  var root = document.documentElement;
  root.lang = isEn ? 'en' : 'id';
  root.classList.toggle('lang-en', isEn);
  var title = root.getAttribute(isEn ? 'data-title-en' : 'data-title-id');
  if (title) document.title = title;
  var btnId = document.getElementById('btn-id');
  var btnEn = document.getElementById('btn-en');
  if (btnId) {
    btnId.classList.toggle('active', !isEn);
    btnId.setAttribute('aria-pressed', String(!isEn));
  }
  if (btnEn) {
    btnEn.classList.toggle('active', isEn);
    btnEn.setAttribute('aria-pressed', String(isEn));
  }
}
(function initLang() {
  var params = new URLSearchParams(window.location.search);
  var langParam = (params.get('lang') || '').toLowerCase();
  var hash = (window.location.hash || '').toLowerCase();
  var lang =
    (langParam === 'en' || langParam === 'id') ? langParam :
    (hash === '#en' || hash === '#id') ? hash.slice(1) :
    ((navigator.language || 'id').toLowerCase().indexOf('id') === 0 ? 'id' : 'en');
  setLang(lang);
})();

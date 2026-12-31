// Google Analytics (visit counts and contact clicks). The measurement ID belongs to the property "premium-moving.co.il".
window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
gtag('js', new Date());
gtag('config', 'G-RKKSZ42FN6');

// contact clicks: phone and WhatsApp links, with where on the page they were clicked
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href]');
  if (!a) return;
  var h = a.getAttribute('href'), kind = h.indexOf('tel:') === 0 ? 'contact_phone' : h.indexOf('wa.me/') > -1 ? 'contact_whatsapp' : '';
  if (kind) gtag('event', kind, { link_place: a.className || 'link' });
});

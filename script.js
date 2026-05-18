'use strict';
/* ============================================================
   ULTRA TV — script.js
   Уніфікована логіка: каталог, кошик, авторизація, чекаут,
   список бажаного, профіль, контакти, спецпропозиції.
============================================================ */

const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

const APP = { user: null, cart: [], products: [] };

const fbReady = () =>
  !!(window.db && window.collection && window.addDoc && window.getDocs &&
     window.deleteDoc && window.doc && window.updateDoc && window.setDoc);

/* ============================================================
   ТОСТ
============================================================ */
function showToast(message, type = 'success') {
  const el = $('#toast');
  if (!el) return;
  const map = {
    success: { icon: 'fa-check-circle',  color: 'var(--green)' },
    error:   { icon: 'fa-times-circle',  color: 'var(--red)' },
    info:    { icon: 'fa-info-circle',   color: 'var(--primary)' },
    warn:    { icon: 'fa-exclamation-triangle', color: 'var(--gold)' },
  };
  const v = map[type] || map.success;
  const ic = el.querySelector('i');
  const sp = el.querySelector('span');
  if (ic) ic.className = `fas ${v.icon}`;
  el.style.borderColor = v.color;
  el.style.color = v.color;
  if (sp) sp.textContent = message;
  el.classList.add('is-show');
  clearTimeout(el._tid);
  el._tid = setTimeout(() => el.classList.remove('is-show'), 3500);
}
window.showToast = showToast;

/* ============================================================
   КОРИСТУВАЧ / ID
============================================================ */
function userId() {
  if (APP.user) return APP.user.uid;
  let g = localStorage.getItem('utv_guestId');
  if (!g) {
    g = 'guest_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem('utv_guestId', g);
  }
  return g;
}

/* ============================================================
   ТОВАРИ
============================================================ */
async function loadProducts() {
  if (APP.products.length) return APP.products;
  const local = (window.PRODUCTS_DATA || []).map((p, i) => ({ ...p, id: p.sku || ('local_' + i) }));
  if (!fbReady()) {
    APP.products = local;
    return APP.products;
  }
  try {
    const snap = await window.getDocs(window.collection(window.db, 'products'));
    const remote = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    // Зливаємо: Firestore має пріоритет, але локальні товари показуються,
    // якщо їх ще не імпортовано в базу. Так каталог завжди має 25+ моделей.
    const seen = new Set(remote.map(p => String(p.sku || p.id)));
    const merged = [...remote];
    local.forEach(p => {
      const key = String(p.sku || p.id);
      if (!seen.has(key)) merged.push(p);
    });
    APP.products = merged;
    return APP.products;
  } catch (e) {
    console.warn('[products] помилка завантаження, fallback на локальні дані', e);
    APP.products = local;
    return APP.products;
  }
}

async function getProduct(id) {
  const products = await loadProducts();
  const found = products.find(p => p.id === id || p.sku === id);
  if (found) return found;
  if (!fbReady()) return null;
  try {
    const snap = await window.getDoc(window.doc(window.db, 'products', id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch { return null; }
}

window.loadProducts = loadProducts;

/* ============================================================
   КОШИК
============================================================ */
async function loadCart() {
  if (!fbReady()) { _cartFromLocal(); return; }
  try {
    const snap = await window.getDocs(
      window.collection(window.db, 'carts', userId(), 'items')
    );
    APP.cart = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
    cartBadgeUpdate();
  } catch { _cartFromLocal(); }
}
function _cartFromLocal() {
  APP.cart = JSON.parse(localStorage.getItem('utv_cart') || '[]')
    .map(i => ({ ...i, docId: i.docId || String(i.productId || Date.now()) }));
  cartBadgeUpdate();
}
function _cartToLocal() {
  localStorage.setItem('utv_cart', JSON.stringify(APP.cart));
}

async function cartAdd(product, qty = 1) {
  if (!product) return;
  const item = {
    productId: String(product.id || product.productId || product.sku || Date.now()),
    name: product.name,
    price: Number(product.price) || 0,
    image: product.image || product.img || (product.images?.[0]) || '',
    qty: qty,
  };
  if (!fbReady()) {
    const ex = APP.cart.find(i => i.productId === item.productId);
    if (ex) ex.qty = (ex.qty || 1) + qty;
    else    APP.cart.push({ ...item, docId: String(Date.now()) });
    _cartToLocal();
    cartBadgeUpdate();
    renderCartPage();
    showToast(`${product.name} — додано в кошик`, 'success');
    return;
  }
  try {
    const uid = userId();
    const snap = await window.getDocs(window.collection(window.db, 'carts', uid, 'items'));
    const ex = snap.docs.find(d => d.data().productId === item.productId);
    if (ex) {
      await window.updateDoc(
        window.doc(window.db, 'carts', uid, 'items', ex.id),
        { qty: (ex.data().qty || 1) + qty, updatedAt: new Date().toISOString() }
      );
    } else {
      await window.addDoc(window.collection(window.db, 'carts', uid, 'items'), {
        ...item, addedAt: new Date().toISOString(),
      });
    }
    await loadCart();
    renderCartPage();
    showToast(`${product.name} — додано в кошик`, 'success');
  } catch (e) {
    console.error('[cart] add error', e);
    showToast('Не вдалося додати товар', 'error');
  }
}
window.cartAdd = cartAdd;

async function cartRemove(docId) {
  if (!fbReady()) {
    APP.cart = APP.cart.filter(i => i.docId !== String(docId));
    _cartToLocal(); cartBadgeUpdate(); renderCartPage();
    showToast('Товар видалено', 'info');
    return;
  }
  try {
    await window.deleteDoc(window.doc(window.db, 'carts', userId(), 'items', String(docId)));
    APP.cart = APP.cart.filter(i => i.docId !== String(docId));
    cartBadgeUpdate(); renderCartPage();
    showToast('Товар видалено', 'info');
  } catch (e) { console.error(e); showToast('Помилка видалення', 'error'); }
}
window.cartRemove = cartRemove;

async function cartChangeQty(docId, delta) {
  const item = APP.cart.find(i => i.docId === String(docId));
  if (!item) return;
  item.qty = Math.max(1, (item.qty || 1) + delta);
  cartBadgeUpdate(); renderCartPage();
  if (!fbReady()) { _cartToLocal(); return; }
  try {
    await window.updateDoc(
      window.doc(window.db, 'carts', userId(), 'items', String(docId)),
      { qty: item.qty }
    );
  } catch (e) { console.error(e); }
}
window.cartChangeQty = cartChangeQty;

async function cartClear() {
  if (!fbReady()) {
    APP.cart = []; _cartToLocal(); cartBadgeUpdate(); return;
  }
  try {
    const snap = await window.getDocs(window.collection(window.db, 'carts', userId(), 'items'));
    await Promise.all(snap.docs.map(d => window.deleteDoc(d.ref)));
    APP.cart = []; cartBadgeUpdate();
  } catch (e) { console.error(e); }
}

function cartTotal() {
  return APP.cart.reduce((sum, i) => sum + (Number(i.price) || 0) * (i.qty || 1), 0);
}

function cartBadgeUpdate() {
  const n = APP.cart.reduce((s, i) => s + (i.qty || 1), 0);
  $$('.cart-badge').forEach(b => { b.textContent = n; b.style.display = n > 0 ? '' : 'none'; });
}

/* Рендер кошика на сторінці cart.html */
function renderCartPage() {
  const list = $('#cart-items');
  const wrap = $('#cart-content');
  const empty = $('#cart-empty');
  if (!list) return;

  if (!APP.cart.length) {
    if (wrap) wrap.style.display = 'none';
    if (empty) empty.style.display = 'block';
    return;
  }
  if (wrap) wrap.style.display = '';
  if (empty) empty.style.display = 'none';

  list.innerHTML = APP.cart.map(item => `
    <div class="cart-item">
      <img src="${item.image || 'pic/w1.webp'}" alt="${item.name}" onerror="this.src='pic/w1.webp'">
      <div>
        <h3>${item.name}</h3>
        <p class="ci-price tabular">${(item.price || 0).toLocaleString('uk-UA')} грн</p>
        <div class="ci-meta">
          <div class="qty-control">
            <button data-act="dec" data-id="${item.docId}"><i class="fas fa-minus"></i></button>
            <input type="text" value="${item.qty || 1}" readonly>
            <button data-act="inc" data-id="${item.docId}"><i class="fas fa-plus"></i></button>
          </div>
          <span class="dim">Сума: <strong class="tabular">${((item.price || 0) * (item.qty || 1)).toLocaleString('uk-UA')} грн</strong></span>
        </div>
      </div>
      <button class="remove-btn" data-act="remove" data-id="${item.docId}" title="Видалити"><i class="fas fa-trash"></i></button>
    </div>
  `).join('');

  list.onclick = e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'inc')    cartChangeQty(id, +1);
    if (btn.dataset.act === 'dec')    cartChangeQty(id, -1);
    if (btn.dataset.act === 'remove') cartRemove(id);
  };

  const sub = cartTotal();
  const promo = APP.promoDiscount || 0;
  const total = sub - promo;
  setText('items-price', `${sub.toLocaleString('uk-UA')} грн`);
  setText('discount-amount', promo ? `−${promo.toLocaleString('uk-UA')} грн` : '—');
  setText('total-price', `${total.toLocaleString('uk-UA')} грн`);
  setText('checkout-total', `${total.toLocaleString('uk-UA')} грн`);
}
window.renderCartPage = renderCartPage;
function setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }

/* ============================================================
   КАРТКА ТОВАРУ (HTML-фабрика)
============================================================ */
function priceFmt(n) { return (Number(n) || 0).toLocaleString('uk-UA'); }

function badgeFor(p) {
  if (p.badge === 'premium') return '<div class="pc-badge pc-badge--premium">Premium</div>';
  if (p.oldPrice && p.oldPrice > p.price) {
    const off = Math.round((1 - p.price / p.oldPrice) * 100);
    return `<div class="pc-badge pc-badge--sale">−${off}%</div>`;
  }
  if (p.price < 16000) return '<div class="pc-badge pc-badge--hot">Економ</div>';
  return '';
}

function makeProductCard(p) {
  const wishList = JSON.parse(localStorage.getItem('utv_wish') || '[]');
  const inWish = wishList.some(w => String(w.id) === String(p.id));
  const tags = (p.tags || []).slice(0, 3).map(t => `<span class="pc-tag">${t}</span>`).join('');
  const card = document.createElement('article');
  card.className = 'product-card';
  card.dataset.brand = p.brand || '';
  card.dataset.price = p.price || 0;
  card.dataset.diagonal = p.diagonal || '';
  card.dataset.rating = p.rating || 0;
  card.dataset.id = p.id;
  if (p.inStock === false) card.classList.add('is-out');

  card.innerHTML = `
    <a class="pc-img" href="product.html?id=${encodeURIComponent(p.id)}">
      <img src="${p.image || 'pic/w1.webp'}" alt="${p.name}" loading="lazy" onerror="this.src='pic/w1.webp'">
      ${badgeFor(p)}
      ${p.rating ? `<span class="pc-rating"><i class="fas fa-star"></i> ${p.rating}</span>` : ''}
    </a>
    <div class="pc-body">
      <span class="pc-brand">${p.brand || ''}${p.diagonal ? ` · ${p.diagonal}"` : ''}</span>
      <a class="pc-name" href="product.html?id=${encodeURIComponent(p.id)}">${p.name}</a>
      ${tags ? `<div class="pc-meta">${tags}</div>` : ''}
      <div class="pc-price tabular">
        <strong>${priceFmt(p.price)} грн</strong>
        ${p.oldPrice && p.oldPrice > p.price ? `<s>${priceFmt(p.oldPrice)} грн</s>` : ''}
      </div>
      <div class="pc-actions">
        <button class="btn btn-primary" data-act="add"><i class="fas fa-cart-plus"></i> В кошик</button>
        <button class="pc-wish ${inWish ? 'is-active' : ''}" data-act="wish" title="У бажане"><i class="fas fa-heart"></i></button>
      </div>
    </div>
  `;

  card.querySelector('[data-act="add"]').addEventListener('click', () => cartAdd(p));
  card.querySelector('[data-act="wish"]').addEventListener('click', e => {
    e.stopPropagation();
    toggleWish(p, e.currentTarget);
  });
  return card;
}
window.makeProductCard = makeProductCard;

/* ============================================================
   WISHLIST
============================================================ */
function getWish() { return JSON.parse(localStorage.getItem('utv_wish') || '[]'); }
function setWish(list) { localStorage.setItem('utv_wish', JSON.stringify(list)); }

function toggleWish(product, btn) {
  const list = getWish();
  const idx = list.findIndex(w => String(w.id) === String(product.id));
  if (idx > -1) {
    list.splice(idx, 1);
    btn?.classList.remove('is-active');
    showToast('Видалено з бажаних', 'info');
  } else {
    list.push({ id: product.id, name: product.name, price: product.price, image: product.image, brand: product.brand, diagonal: product.diagonal });
    btn?.classList.add('is-active');
    showToast('Додано до бажаних', 'success');
  }
  setWish(list);
  if (typeof renderWishlistPage === 'function') renderWishlistPage();
}
window.toggleWish = toggleWish;

/* ============================================================
   КАТАЛОГ + ФІЛЬТРИ
============================================================ */
async function renderCatalog() {
  const grid = $('#catalog-grid');
  const loader = $('#catalog-loader');
  const counter = $('#product-count');
  if (!grid) return;

  if (loader) loader.style.display = '';
  grid.innerHTML = '';

  const products = await loadProducts();
  if (loader) loader.remove();

  if (!products.length) {
    grid.innerHTML = '<div class="products-empty">Товари не знайдено</div>';
    return;
  }
  products.forEach(p => grid.appendChild(makeProductCard(p)));
  if (counter) counter.textContent = `(${products.length})`;
  initCatalogFilters();
}

function initCatalogFilters() {
  const grid = $('#catalog-grid');
  if (!grid) return;

  function applyFilters() {
    const brands = $$('.brand-filter:checked').map(i => i.value);
    const minP = parseInt($('#price-min')?.value, 10) || 0;
    const maxP = parseInt($('#price-max')?.value, 10) || Infinity;
    const diag = $('#diagonal-filter')?.value;
    const sort = $('#sort-by')?.value || 'default';
    let visible = [];

    $$('.product-card', grid).forEach(c => {
      const ok =
        (!brands.length || brands.includes(c.dataset.brand)) &&
        +c.dataset.price >= minP &&
        +c.dataset.price <= maxP &&
        (!diag || diag === 'all' || c.dataset.diagonal === diag);
      c.style.display = ok ? '' : 'none';
      if (ok) visible.push(c);
    });

    if (sort !== 'default') {
      visible.sort((a, b) => {
        if (sort === 'price-asc')  return +a.dataset.price - +b.dataset.price;
        if (sort === 'price-desc') return +b.dataset.price - +a.dataset.price;
        if (sort === 'rating')     return +b.dataset.rating - +a.dataset.rating;
        return 0;
      });
      visible.forEach(c => grid.appendChild(c));
    }

    const cnt = $('#product-count');
    if (cnt) cnt.textContent = `(${visible.length})`;
  }

  $('#apply-filters')?.addEventListener('click', applyFilters);
  $('#sort-by')?.addEventListener('change', applyFilters);
  $$('.brand-filter').forEach(cb => cb.addEventListener('change', applyFilters));
  $('#diagonal-filter')?.addEventListener('change', applyFilters);
  $('#price-min')?.addEventListener('input', applyFilters);
  $('#price-max')?.addEventListener('input', applyFilters);

  $('#reset-filters')?.addEventListener('click', () => {
    $$('.brand-filter').forEach(cb => cb.checked = false);
    ['price-min','price-max'].forEach(id => { const el = $('#' + id); if (el) el.value = ''; });
    const d = $('#diagonal-filter'); if (d) d.value = 'all';
    const s = $('#sort-by'); if (s) s.value = 'default';
    applyFilters();
  });

  $$('.view-toggle button').forEach(btn => btn.addEventListener('click', () => {
    $$('.view-toggle button').forEach(b => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    grid.classList.toggle('list-view', btn.dataset.view === 'list');
  }));
}

/* ============================================================
   FEATURED ROW (главная)
============================================================ */
async function renderFeaturedRow() {
  const row = $('#featured-row');
  if (!row) return;
  const products = await loadProducts();
  const top = [...products].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 8);
  row.innerHTML = '';
  top.forEach(p => row.appendChild(makeProductCard(p)));
  $('#featured-prev')?.addEventListener('click', () => row.scrollBy({ left: -280, behavior: 'smooth' }));
  $('#featured-next')?.addEventListener('click', () => row.scrollBy({ left:  280, behavior: 'smooth' }));
}

/* ============================================================
   PRODUCT PAGE
============================================================ */
async function renderProductPage() {
  const container = $('#product-page');
  if (!container) return;
  const id = new URL(location.href).searchParams.get('id');
  const loader = $('#product-loader');
  if (loader) loader.style.display = '';
  if (!id) {
    container.innerHTML = '<div class="empty-state"><h2>Товар не вказано</h2><a class="btn btn-primary" href="catalog.html">До каталогу</a></div>';
    return;
  }
  const product = await getProduct(id);
  if (loader) loader.style.display = 'none';
  if (!product) {
    container.innerHTML = '<div class="empty-state"><h2>Товар не знайдено</h2><p>Можливо, він був знятий з продажу. Подивіться інші моделі в каталозі.</p><a class="btn btn-primary" href="catalog.html">До каталогу</a></div>';
    return;
  }

  document.title = `${product.name} — ULTRA TV`;
  const images = product.images && product.images.length ? product.images : [product.image || 'pic/w1.webp'];
  const tags = (product.tags || []).map(t => `<span class="pc-tag">${t}</span>`).join('');
  const features = [];
  if (product.diagonal) features.push({ ic: 'fa-tv', txt: `Діагональ ${product.diagonal}"` });
  if (product.specs?.Технологія) features.push({ ic: 'fa-microchip', txt: product.specs['Технологія'] });
  if (product.specs?.Частота) features.push({ ic: 'fa-bolt', txt: product.specs['Частота'] });
  if (product.specs?.HDR) features.push({ ic: 'fa-image', txt: 'HDR · ' + product.specs.HDR });
  if (product.specs?.ОС) features.push({ ic: 'fa-mobile-alt', txt: 'ОС: ' + product.specs['ОС'] });
  if (product.specs?.Звук) features.push({ ic: 'fa-volume-up', txt: product.specs['Звук'] });

  const specsRows = product.specs
    ? Object.entries(product.specs).map(([k, v]) =>
        `<tr><td>${k.replace(/_/g, ' ')}</td><td>${v}</td></tr>`
      ).join('')
    : '<tr><td colspan="2" class="dim">Специфікації не вказано</td></tr>';

  const oldPriceBlock = product.oldPrice && product.oldPrice > product.price
    ? `<s class="tabular">${priceFmt(product.oldPrice)} грн</s>
       <span class="save">−${Math.round((1 - product.price / product.oldPrice) * 100)}%</span>`
    : '';

  container.innerHTML = `
    <div class="breadcrumbs">
      <a href="index.html">Головна</a> <i class="fas fa-chevron-right"></i>
      <a href="catalog.html">Каталог</a> <i class="fas fa-chevron-right"></i>
      <span>${product.name}</span>
    </div>
    <div class="product-layout">
      <div class="product-gallery">
        <img class="main-img" id="prodMainImg" src="${images[0]}" alt="${product.name}" onerror="this.src='pic/w1.webp'">
        ${images.length > 1 ? `
          <div class="gallery-thumbs">
            ${images.map((src, i) => `<button class="${i === 0 ? 'is-active' : ''}" data-src="${src}"><img src="${src}" alt=""></button>`).join('')}
          </div>` : ''}
      </div>
      <div class="product-info">
        <div class="brand-line">
          <span class="pill">${product.brand}</span>
          ${product.series ? `<span>· ${product.series}</span>` : ''}
          ${product.rating ? `<span class="product-rate">· <i class="fas fa-star"></i> ${product.rating} <small class="dim">(${product.reviewsCount || 0})</small></span>` : ''}
          <span style="margin-left:auto" class="${product.inStock !== false ? 'text-success' : 'text-danger'}">
            <i class="fas fa-${product.inStock !== false ? 'check-circle' : 'times-circle'}"></i>
            ${product.inStock !== false ? 'В наявності' : 'Немає в наявності'}
          </span>
        </div>
        <h1>${product.name}</h1>
        <p class="short-desc">${product.short || product.description?.split('. ')[0] || ''}</p>
        <div class="price-row tabular">
          <strong>${priceFmt(product.price)} грн</strong>
          ${oldPriceBlock}
        </div>
        ${tags ? `<div class="tag-row">${tags}</div>` : ''}
        ${features.length ? `
          <div class="feature-row">
            ${features.map(f => `<div class="feature-pill"><i class="fas ${f.ic}"></i> ${f.txt}</div>`).join('')}
          </div>` : ''}
        <div class="product-buy-row">
          <div class="qty-control">
            <button data-q="dec"><i class="fas fa-minus"></i></button>
            <input type="text" id="qtyInput" value="1" readonly>
            <button data-q="inc"><i class="fas fa-plus"></i></button>
          </div>
          <button class="btn btn-primary btn-lg" id="addToCartBtn"><i class="fas fa-cart-plus"></i> Додати в кошик</button>
          <button class="btn btn-ghost" id="wishBtn"><i class="fas fa-heart"></i> У бажане</button>
        </div>
        <p class="dim" style="font-size:13px">
          <i class="fas fa-truck" style="margin-right:6px;color:var(--green)"></i>Безкоштовна доставка по Україні
          &nbsp;·&nbsp;
          <i class="fas fa-shield-alt" style="margin-right:6px;color:var(--gold)"></i>Гарантія 2 роки
        </p>
      </div>
    </div>

    <section class="spec-block">
      <h2>Опис</h2>
      <p class="muted" style="line-height:1.7">${product.description || product.short || ''}</p>
    </section>

    <section class="spec-block">
      <h2>Технічні характеристики</h2>
      <table class="spec-table">${specsRows}</table>
    </section>

    <section class="spec-block">
      <h2>Схожі моделі</h2>
      <div class="products-grid" id="related-grid"></div>
    </section>
  `;

  /* галерея */
  $$('.gallery-thumbs button', container).forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.gallery-thumbs button', container).forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      $('#prodMainImg').src = btn.dataset.src;
    });
  });

  /* кількість + дії */
  let qty = 1;
  const qtyInput = $('#qtyInput', container);
  $$('button[data-q]', container).forEach(b => b.addEventListener('click', () => {
    qty = Math.max(1, qty + (b.dataset.q === 'inc' ? 1 : -1));
    qtyInput.value = qty;
  }));
  $('#addToCartBtn', container).addEventListener('click', () => cartAdd(product, qty));
  $('#wishBtn', container).addEventListener('click', e => {
    toggleWish(product, e.currentTarget);
    e.currentTarget.classList.toggle('is-active');
  });
  if (getWish().some(w => String(w.id) === String(product.id))) $('#wishBtn').classList.add('is-active');

  /* схожі */
  const all = await loadProducts();
  const related = all.filter(p => p.id !== product.id && (p.brand === product.brand || Math.abs((p.diagonal || 0) - (product.diagonal || 0)) <= 5))
    .slice(0, 4);
  const grid = $('#related-grid', container);
  related.forEach(p => grid.appendChild(makeProductCard(p)));
}

/* ============================================================
   WISHLIST PAGE
============================================================ */
function renderWishlistPage() {
  const grid = $('#wishlist-grid');
  if (!grid) return;
  const wish = getWish();
  const empty = $('#wishlist-empty');
  const wrap = $('#wishlist-wrap');
  if (!wish.length) {
    if (wrap) wrap.style.display = 'none';
    if (empty) empty.style.display = 'block';
    return;
  }
  if (wrap) wrap.style.display = '';
  if (empty) empty.style.display = 'none';
  grid.innerHTML = '';
  wish.forEach(p => grid.appendChild(makeProductCard(p)));
}
window.renderWishlistPage = renderWishlistPage;

/* ============================================================
   OFFERS PAGE — товари зі знижкою з Firestore
============================================================ */
async function renderOffersPage() {
  const grid = $('#offers-grid');
  if (!grid) return;
  const products = await loadProducts();
  const onSale = products
    .filter(p => p.oldPrice && p.oldPrice > p.price)
    .sort((a, b) => (1 - a.price / a.oldPrice) - (1 - b.price / b.oldPrice))
    .reverse();
  if (!onSale.length) {
    grid.innerHTML = '<div class="products-empty">Активних спецпропозицій немає. Слідкуйте за оновленнями!</div>';
    return;
  }
  grid.innerHTML = '';
  onSale.forEach(p => grid.appendChild(makeProductCard(p)));
}

/* ============================================================
   AUTH
============================================================ */
function initAuth() {
  if (!window.firebaseAuth?.onAuthStateChanged && !window.onAuthStateChanged) {
    syncAuthUI();
    return;
  }
  window.onAuthStateChanged(window.firebaseAuth, async user => {
    APP.user = user;
    syncAuthUI();
    await loadCart();
    renderCartPage();
  });
}

async function doLogin(email, pw) {
  if (!window.signInWithEmailAndPassword) {
    const users = JSON.parse(localStorage.getItem('utv_users') || '[]');
    const u = users.find(x => x.email === email && x.password === pw);
    if (!u) return showToast('Невірний email або пароль', 'error');
    localStorage.setItem('utv_loggedIn', 'true');
    localStorage.setItem('utv_name', u.name);
    closeModal('loginModal'); syncAuthUI();
    return showToast('Вхід виконано', 'success');
  }
  try {
    await window.signInWithEmailAndPassword(window.firebaseAuth, email, pw);
    closeModal('loginModal');
    showToast('Вхід виконано', 'success');
  } catch (e) {
    const m = {
      'auth/invalid-credential': 'Невірний email або пароль',
      'auth/user-not-found':     'Користувача не знайдено',
      'auth/wrong-password':     'Невірний пароль',
      'auth/invalid-email':      'Невірна адреса email',
      'auth/too-many-requests':  'Забагато спроб. Спробуйте пізніше',
    };
    showToast(m[e.code] || 'Помилка входу: ' + e.message, 'error');
  }
}

async function doRegister(name, email, pw) {
  if (!window.createUserWithEmailAndPassword) {
    const users = JSON.parse(localStorage.getItem('utv_users') || '[]');
    if (users.some(u => u.email === email)) return showToast('Email вже зареєстровано', 'error');
    users.push({ name, email, password: pw });
    localStorage.setItem('utv_users', JSON.stringify(users));
    closeModal('registerModal');
    showToast('Реєстрація успішна. Тепер увійдіть.', 'success');
    setTimeout(() => openModal('loginModal'), 350);
    return;
  }
  try {
    const cred = await window.createUserWithEmailAndPassword(window.firebaseAuth, email, pw);
    if (window.updateProfile) await window.updateProfile(cred.user, { displayName: name });
    if (fbReady() && window.setDoc) {
      await window.setDoc(window.doc(window.db, 'users', cred.user.uid), {
        name, email, createdAt: new Date().toISOString(),
      });
    }
    closeModal('registerModal');
    showToast('Реєстрацію успішно завершено', 'success');
  } catch (e) {
    const m = {
      'auth/email-already-in-use': 'Email вже використовується',
      'auth/weak-password':        'Пароль має бути не менше 6 символів',
      'auth/invalid-email':        'Невірна адреса email',
    };
    showToast(m[e.code] || 'Помилка реєстрації: ' + e.message, 'error');
  }
}

async function doLogout() {
  if (window.signOut && window.firebaseAuth) {
    try { await window.signOut(window.firebaseAuth); } catch {}
  }
  localStorage.removeItem('utv_loggedIn');
  localStorage.removeItem('utv_name');
  APP.user = null; APP.cart = [];
  cartBadgeUpdate();
  syncAuthUI();
  showToast('Ви вийшли з акаунту', 'info');
}

function syncAuthUI() {
  const loggedIn = !!(APP.user || localStorage.getItem('utv_loggedIn') === 'true');
  const name = APP.user?.displayName || APP.user?.email?.split('@')[0] || localStorage.getItem('utv_name') || '';

  $$('.auth-area').forEach(area => {
    if (loggedIn && name) {
      area.innerHTML = `
        <a href="profile.html" class="btn btn-soft btn-sm">
          <i class="fas fa-user-circle"></i>
          <span class="hide-mobile">${name}</span>
        </a>
        <button class="btn btn-ghost btn-sm" data-act="logout">
          <i class="fas fa-sign-out-alt"></i>
          <span class="hide-mobile">Вийти</span>
        </button>`;
      area.querySelector('[data-act="logout"]').addEventListener('click', doLogout);
    } else {
      area.innerHTML = `
        <button class="btn btn-ghost btn-sm" data-act="login"><i class="fas fa-user"></i> <span class="hide-mobile">Увійти</span></button>
        <button class="btn btn-primary btn-sm" data-act="register"><span class="hide-mobile">Реєстрація</span><i class="fas fa-user-plus"></i></button>
      `;
      area.querySelector('[data-act="login"]')?.addEventListener('click', () => openModal('loginModal'));
      area.querySelector('[data-act="register"]')?.addEventListener('click', () => openModal('registerModal'));
    }
  });

  /* hint у профілі / wishlist */
  document.body.classList.toggle('is-auth', loggedIn);
  if (typeof renderProfilePage === 'function') renderProfilePage();
}

/* ============================================================
   МОДАЛКИ
============================================================ */
function openModal(id) {
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (!el) return;
  el.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (!el) return;
  el.classList.remove('is-open');
  document.body.style.overflow = '';
}
window.openModal = openModal;
window.closeModal = closeModal;

window.switchToRegister = () => { closeModal('loginModal'); setTimeout(() => openModal('registerModal'), 200); };
window.switchToLogin = () => { closeModal('registerModal'); setTimeout(() => openModal('loginModal'), 200); };

/* ============================================================
   ЧЕКАУТ
============================================================ */
let _checkoutStep = 1;
function gotoCheckoutStep(n) {
  _checkoutStep = n;
  $$('.checkout-section').forEach((s, i) => s.classList.toggle('active', i + 1 === n));
  $$('.checkout-step').forEach((s, i) => {
    s.classList.remove('active', 'done');
    if (i + 1 === n) s.classList.add('active');
    if (i + 1 < n)   s.classList.add('done');
  });
  const ft = $('#checkout-footer');
  if (ft) ft.style.display = n === 3 ? 'none' : '';
}
window.gotoCheckoutStep = gotoCheckoutStep;

async function confirmOrder() {
  const sub = cartTotal();
  const promo = APP.promoDiscount || 0;
  const total = Math.max(0, sub - promo);
  const delivery = $('.delivery-opt.selected h4')?.textContent.trim() || 'Нова Пошта';
  const payment  = $('.pay-opt.selected strong')?.textContent.trim() || 'Картка Visa / Mastercard';
  const order = {
    items: APP.cart.map(i => ({
      productId: i.productId, name: i.name, price: i.price, qty: i.qty || 1, image: i.image,
    })),
    subtotal: sub, discount: promo, total,
    delivery, payment,
    customer: {
      firstName: $('#co-firstName')?.value || '',
      lastName:  $('#co-lastName')?.value  || '',
      phone:     $('#co-phone')?.value     || '',
      email:     $('#co-email')?.value     || '',
      city:      $('#co-city')?.value      || '',
      comment:   $('#co-comment')?.value   || '',
    },
    userId: userId(),
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  let id = null;
  if (fbReady()) {
    try {
      const ref = await window.addDoc(window.collection(window.db, 'orders'), order);
      id = ref.id;
    } catch (e) { console.error('[order] save error', e); }
  }
  if (!id) {
    id = 'L' + Date.now().toString(36).toUpperCase();
    const local = JSON.parse(localStorage.getItem('utv_orders') || '[]');
    local.push({ id, ...order });
    localStorage.setItem('utv_orders', JSON.stringify(local));
  }
  await cartClear();
  renderCartPage();
  gotoCheckoutStep(3);
  const num = $('#order-number');
  if (num) num.textContent = id.substring(0, 8).toUpperCase();
  showToast('Замовлення оформлено! Дякуємо за покупку.', 'success');
}
window.confirmOrder = confirmOrder;

/* ============================================================
   ПРОМОКОД
============================================================ */
function initPromo() {
  const btn = $('#applyPromo');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const codes = { ULTRA10: 10, DIPLOMA: 15, OLED20: 20 };
    const code  = $('#promoInput').value.trim().toUpperCase();
    if (!codes[code]) {
      APP.promoDiscount = 0;
      renderCartPage();
      return showToast('Невірний промокод', 'error');
    }
    const sub = cartTotal();
    APP.promoDiscount = Math.round(sub * codes[code] / 100);
    renderCartPage();
    showToast(`Знижку ${codes[code]}% застосовано`, 'success');
  });
}

/* ============================================================
   PROFILE PAGE
============================================================ */
async function renderProfilePage() {
  const root = $('#profile-page');
  if (!root) return;
  if (!APP.user && localStorage.getItem('utv_loggedIn') !== 'true') {
    root.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-user-lock big"></i>
        <h2>Потрібна авторизація</h2>
        <p>Увійдіть, щоб переглянути профіль та історію замовлень.</p>
        <button class="btn btn-primary" onclick="openModal('loginModal')"><i class="fas fa-sign-in-alt"></i> Увійти</button>
      </div>`;
    return;
  }

  const name  = APP.user?.displayName || localStorage.getItem('utv_name') || 'Покупець';
  const email = APP.user?.email || '—';
  const initial = (name[0] || 'U').toUpperCase();

  // зчитування замовлень
  let orders = [];
  if (fbReady() && APP.user) {
    try {
      const q = window.query(
        window.collection(window.db, 'orders'),
        window.where('userId', '==', userId()),
      );
      const snap = await window.getDocs(q);
      orders = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                       .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (e) { console.warn(e); }
  }
  const localOrders = JSON.parse(localStorage.getItem('utv_orders') || '[]');
  orders = [...orders, ...localOrders.filter(lo => !orders.some(o => o.id === lo.id))]
           .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  root.innerHTML = `
    <div class="profile-grid">
      <aside class="profile-card">
        <div class="profile-avatar">${initial}</div>
        <div class="profile-name">${name}</div>
        <div class="profile-email">${email}</div>
        <div class="profile-tabs">
          <button class="is-active"><i class="fas fa-receipt"></i> Замовлення (${orders.length})</button>
          <a href="wishlist.html" style="text-decoration:none"><button style="width:100%"><i class="fas fa-heart"></i> Бажане (${getWish().length})</button></a>
          <button class="danger" data-act="logout"><i class="fas fa-sign-out-alt"></i> Вийти</button>
        </div>
      </aside>
      <section>
        <h1 style="font-size:24px;margin-bottom:6px">Історія замовлень</h1>
        <p class="muted" style="margin-bottom:20px">Всі ваші замовлення тут — від нових до завершених.</p>
        <div class="orders-list" id="orders-list"></div>
      </section>
    </div>`;
  $('[data-act="logout"]', root).addEventListener('click', doLogout);

  const list = $('#orders-list', root);
  if (!orders.length) {
    list.innerHTML = `
      <div class="empty-state" style="margin:0;padding:48px 20px">
        <i class="fas fa-shopping-bag big"></i>
        <h2>Ще немає замовлень</h2>
        <p>Перегляньте каталог і оформіть перше замовлення.</p>
        <a class="btn btn-primary" href="catalog.html">До каталогу</a>
      </div>`;
    return;
  }

  list.innerHTML = orders.map(o => `
    <div class="order-row">
      <div class="order-head">
        <div>
          <div class="order-id">№ <strong>${(o.id || '').substring(0, 8).toUpperCase()}</strong></div>
          <small class="dim">${new Date(o.createdAt).toLocaleString('uk-UA')}</small>
        </div>
        <span class="order-status ${o.status === 'new' ? 'pending' : ''}">${o.status === 'new' ? 'Нове' : 'Виконано'}</span>
      </div>
      <ul>
        ${(o.items || []).map(it => `<li>${it.name} <span class="dim">× ${it.qty}</span> <span style="float:right" class="tabular">${priceFmt((it.price || 0) * (it.qty || 1))} грн</span></li>`).join('')}
      </ul>
      <div class="summary-row total">
        <span class="dim">Доставка: ${o.delivery || '—'} · Оплата: ${o.payment || '—'}</span>
        <span class="order-total tabular">${priceFmt(o.total)} грн</span>
      </div>
    </div>
  `).join('');
}
window.renderProfilePage = renderProfilePage;

/* ============================================================
   ВЗАЄМОДІЯ — DOM bootstrap
============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  /* ── header burger / drawer ── */
  const burger = $('#burger');
  const drawer = $('#drawer');
  const drawerOverlay = $('#drawer-overlay');
  const drawerClose = $('#drawer-close');
  const openDrawer = () => { drawer?.classList.add('is-open'); drawerOverlay?.classList.add('is-open'); document.body.style.overflow = 'hidden'; };
  const closeDrawer = () => { drawer?.classList.remove('is-open'); drawerOverlay?.classList.remove('is-open'); document.body.style.overflow = ''; };
  burger?.addEventListener('click', openDrawer);
  drawerClose?.addEventListener('click', closeDrawer);
  drawerOverlay?.addEventListener('click', closeDrawer);

  /* ── глобальні модалки ── */
  $$('.modal').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); });
    m.querySelectorAll('[data-modal-close]').forEach(b => b.addEventListener('click', () => closeModal(m.id)));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $$('.modal.is-open').forEach(m => closeModal(m.id));
  });

  /* ── логін / реєстрація ── */
  $('#loginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    await doLogin($('#loginEmail').value.trim(), $('#loginPassword').value);
  });
  $('#registerForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const pw = $('#regPassword').value;
    const pw2 = $('#regPasswordConfirm').value;
    if (pw !== pw2) return showToast('Паролі не збігаються', 'error');
    if (pw.length < 6) return showToast('Пароль має містити мінімум 6 символів', 'error');
    await doRegister(
      $('#regUsername').value.trim(),
      $('#regEmail').value.trim(),
      pw
    );
  });

  /* ── контактна форма ── */
  $('#contactForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = {
      name:    $('#contact-name').value.trim(),
      phone:   $('#contact-phone').value.trim(),
      email:   $('#contact-email').value.trim(),
      subject: $('#contact-subject').value,
      message: $('#contact-message').value.trim(),
      createdAt: new Date().toISOString(),
    };
    if (fbReady()) {
      try { await window.addDoc(window.collection(window.db, 'messages'), data); } catch (err) { console.error(err); }
    }
    showToast('Повідомлення надіслано. Дякуємо!', 'success');
    e.target.reset();
  });

  /* ── newsletter (лише UI) ── */
  $('#newsletterForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const email = e.target.querySelector('input[type="email"]').value.trim();
    if (!email) return;
    if (fbReady()) {
      try { await window.addDoc(window.collection(window.db, 'subscribers'), { email, createdAt: new Date().toISOString() }); } catch {}
    }
    showToast('Дякуємо! Ви підписалися на розсилку.', 'success');
    e.target.reset();
  });

  /* ── delivery / payment ── */
  $$('.delivery-opt').forEach(o => o.addEventListener('click', () => {
    $$('.delivery-opt').forEach(x => x.classList.remove('selected'));
    o.classList.add('selected');
  }));
  $$('.pay-opt').forEach(o => o.addEventListener('click', () => {
    $$('.pay-opt').forEach(x => x.classList.remove('selected'));
    o.classList.add('selected');
  }));

  /* ── чекаут ── */
  $('#open-checkout')?.addEventListener('click', () => {
    if (!APP.cart.length) return showToast('Кошик порожній', 'warn');
    gotoCheckoutStep(1);
    openModal('checkoutModal');
  });
  $('#checkout-step1-form')?.addEventListener('submit', e => { e.preventDefault(); gotoCheckoutStep(2); });

  /* ── промокод ── */
  initPromo();

  /* ── кнопки "купити" на банерах (offers/cards) ── */
  document.addEventListener('click', e => {
    const ob = e.target.closest('[data-buy]');
    if (!ob) return;
    cartAdd({
      id: ob.dataset.id || ('offer_' + Date.now()),
      name: ob.dataset.name,
      price: parseInt(ob.dataset.price, 10) || 0,
      image: ob.dataset.img || '',
    });
  });

  /* ── scroll top ── */
  const fabTop = $('#fab-top');
  if (fabTop) {
    window.addEventListener('scroll', () => fabTop.classList.toggle('is-show', scrollY > 300), { passive: true });
    fabTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  /* ── reveal-on-scroll ── */
  const ro = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) en.target.classList.add('is-in');
  }), { threshold: 0.1 });
  $$('.reveal').forEach(el => ro.observe(el));

  /* ── анімовані числа в hero ── */
  function animNums() {
    $$('.stat-num').forEach(el => {
      const target = parseInt(el.dataset.count, 10); if (!target) return;
      let cur = 0; const step = Math.max(1, Math.round(target / 60));
      const tick = () => {
        cur += step;
        if (cur < target) { el.textContent = cur.toLocaleString('uk-UA'); requestAnimationFrame(tick); }
        else el.textContent = target.toLocaleString('uk-UA');
      };
      tick();
    });
  }
  const heroEl = $('.hero');
  if (heroEl) new IntersectionObserver(([en]) => { if (en.isIntersecting) animNums(); }, { threshold: .4 }).observe(heroEl);

  /* ── таймер (offers) ── */
  const dEl = $('#days');
  if (dEl) {
    const saved = JSON.parse(localStorage.getItem('utv_timer') || 'null');
    let [d, h, m, s] = saved ? [saved.d, saved.h, saved.m, saved.s] : [2, 23, 59, 41];
    setInterval(() => {
      s--; if (s < 0) { s = 59; m--; }
      if (m < 0)      { m = 59; h--; }
      if (h < 0)      { h = 23; d--; }
      if (d < 0)        d = 0;
      $('#days').textContent     = String(d).padStart(2, '0');
      $('#hours').textContent    = String(h).padStart(2, '0');
      $('#minutes').textContent  = String(m).padStart(2, '0');
      $('#seconds').textContent  = String(s).padStart(2, '0');
      localStorage.setItem('utv_timer', JSON.stringify({ d, h, m, s }));
    }, 1000);
  }

  /* ── FAQ ── */
  $$('.faq-q').forEach(q => q.addEventListener('click', () => q.classList.toggle('is-open')));

  /* ── чекаємо firebase і запускаємо рендер ── */
  const start = async () => {
    initAuth();
    await loadCart();
    renderCartPage();
    renderCatalog();
    renderFeaturedRow();
    renderOffersPage();
    renderWishlistPage();
    renderProductPage();
    renderProfilePage();
  };
  if (fbReady()) start();
  else {
    let tries = 0;
    const wait = setInterval(() => {
      if (fbReady() || tries++ > 30) {
        clearInterval(wait);
        if (!fbReady()) console.warn('[boot] Firebase not ready, fallback на локальні дані');
        start();
      }
    }, 150);
  }

  cartBadgeUpdate();
});

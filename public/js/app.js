(function () {
  window.NM = window.NM || {};
  const U = window.NM.utils;

  const state = {
    settings: null,
    categories: [],
    collections: [],
    favourites: loadLocalIds('nm_favourites'),
    cart: loadLocalIds('nm_cart'),
    mobileDrawerOpen: false
  };
  window.NM.state = state;

  function loadLocalIds(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalIds(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { }
  }

  function toggleFavourite(id) {
    const idx = state.favourites.indexOf(id);
    if (idx >= 0) {
      state.favourites.splice(idx, 1);
      U.showToast('Removed from Favourites.');
    } else {
      state.favourites.push(id);
      U.showToast('Added to Favourites.');
    }
    saveLocalIds('nm_favourites', state.favourites);
    updateBadgeCounts();
  }

  function addToCart(num) {
    if (!num || num.status !== 'Available') {
      U.showToast('Only Available numbers can be added to cart.', true);
      return;
    }
    if (state.cart.includes(num.id)) {
      U.showToast('This VIP number is already in your cart.');
      return;
    }
    state.cart.push(num.id);
    saveLocalIds('nm_cart', state.cart);
    updateBadgeCounts();
    U.showToast(num.formattedNumber + ' added to Cart.');
  }

  function removeFromCart(id) {
    const idx = state.cart.indexOf(id);
    if (idx >= 0) {
      state.cart.splice(idx, 1);
      saveLocalIds('nm_cart', state.cart);
      updateBadgeCounts();
    }
  }

  function clearCart() {
    state.cart = [];
    saveLocalIds('nm_cart', state.cart);
    updateBadgeCounts();
  }

  function updateBadgeCounts() {
    document.querySelectorAll('[data-fav-count]').forEach(el => {
      el.textContent = state.favourites.length;
    });
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = state.cart.length;
    });
  }

  async function refreshBootstrap() {
    const data = await U.apiFetch('/api/bootstrap');
    state.settings = data.settings;
    state.categories = data.categories || [];
    state.collections = data.collections || [];
    return data;
  }
  window.NM.refreshBootstrap = refreshBootstrap;

  function navigate(path) {
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    state.mobileDrawerOpen = false;
    route();
  }
  window.NM.navigate = navigate;

  // Global delegated link handler
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-link]');
    if (link) {
      e.preventDefault();
      navigate(link.getAttribute('data-link'));
      return;
    }
  });

  window.addEventListener('popstate', () => route());

  function statusBadgeHtml(status) {
    const s = (status || 'Available').toLowerCase();
    const cls = s === 'available' ? 'status-available'
      : s === 'reserved' ? 'status-reserved'
        : s === 'sold' ? 'status-sold'
          : 'status-unavailable';
    return `<span class="status-badge ${cls}">${U.escapeHtml(status)}</span>`;
  }

  function renderNumberCard(n) {
    const isFav = state.favourites.includes(n.id);
    const inCart = state.cart.includes(n.id);
    const isAvail = n.status === 'Available';
    const isSold = n.status === 'Sold';

    return `
      <article class="number-card ${isSold ? 'is-sold' : ''}" data-number-id="${U.escapeHtml(n.id)}">
        <div>
          <div class="card-meta-row">
            <a href="/series/${U.escapeHtml(n.categorySlug)}" data-link="/series/${U.escapeHtml(n.categorySlug)}" class="category-chip">${U.escapeHtml(n.categoryName)}</a>
            ${statusBadgeHtml(n.status)}
          </div>
          <a href="/number/${U.escapeHtml(n.id)}" data-link="/number/${U.escapeHtml(n.id)}" class="vip-digits-link">
            <div class="vip-digits">${U.escapeHtml(n.formattedNumber)}</div>
          </a>
          <div class="number-card-sub">
            <span class="vip-price">${U.formatPrice(n.price)}</span>
            ${n.operatorName ? `<span>${U.escapeHtml(n.operatorName)}</span>` : '<span></span>'}
          </div>
          <p class="card-desc-snippet">${U.escapeHtml(n.description || (n.categoryName + ' signature mobile number'))}</p>
        </div>
        <div class="card-actions">
          <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-action-fav="${U.escapeHtml(n.id)}" title="${isFav ? 'Remove from Favourites' : 'Add to Favourites'}" aria-label="Toggle Favourite">
            ${U.Icons.heart(isFav, 17)}
          </button>
          <button type="button" class="btn ${inCart ? 'btn-outline' : 'btn-gold'} btn-sm" data-action-cart="${U.escapeHtml(n.id)}" ${!isAvail ? 'disabled' : ''}>
            ${isSold ? 'SOLD' : (!isAvail ? U.escapeHtml(n.status) : (inCart ? 'In Cart' : 'Add to Cart'))}
          </button>
          <a href="/number/${U.escapeHtml(n.id)}" data-link="/number/${U.escapeHtml(n.id)}" class="btn btn-surface btn-sm">Details</a>
        </div>
      </article>
    `;
  }

  function bindNumberCardActions(container) {
    container.querySelectorAll('[data-action-fav]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-action-fav');
        toggleFavourite(id);
        const nowFav = state.favourites.includes(id);
        btn.classList.toggle('active', nowFav);
        btn.innerHTML = U.Icons.heart(nowFav, 17);
      });
    });

    container.querySelectorAll('[data-action-cart]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-action-cart');
        try {
          const res = await U.apiFetch('/api/numbers/' + encodeURIComponent(id));
          addToCart(res.number);
          if (state.cart.includes(id)) {
            btn.classList.remove('btn-gold');
            btn.classList.add('btn-outline');
            btn.textContent = 'In Cart';
          }
        } catch (err) {
          U.showToast(err.message, true);
        }
      });
    });
  }

  function renderHeaderAndFooterShell(activePath, bodyHtml) {
    const s = state.settings || {};
    const cats = state.categories || [];
    const currentUrl = window.location.pathname;

    const app = document.getElementById('app');
    app.innerHTML = `
      <header class="site-header">
        <div class="container header-inner">
          <a href="/" data-link="/" class="brand-logo">
            ${U.Icons.logoMark(38)}
            <div class="brand-wordmark">
              <span class="brand-title">${U.escapeHtml(s.businessName || 'NUMBER MANIA')}</span>
              <span class="brand-sub">VIP Number Vault</span>
            </div>
          </a>

          <form class="header-search" id="global-header-search">
            <input type="text" id="global-search-input" placeholder="Search digits (e.g. 0000, 98765)..." aria-label="Search VIP Numbers" />
            <button type="submit" aria-label="Search">${U.Icons.search(17)}</button>
          </form>

          <nav class="nav-links" aria-label="Main Navigation">
            <a href="/" data-link="/" class="nav-link ${currentUrl === '/' ? 'active' : ''}">Home</a>
            <a href="/series/all-numbers" data-link="/series/all-numbers" class="nav-link ${currentUrl.startsWith('/series/') ? 'active' : ''}">All Series</a>
            <a href="/#categories-section" class="nav-link" data-scroll="categories-section">Categories</a>
            <a href="/#contact-section" class="nav-link" data-scroll="contact-section">Contact</a>
            <a href="/admin" data-link="/admin" class="nav-link ${currentUrl === '/admin' ? 'active' : ''}">Admin</a>
          </nav>

          <div class="header-actions">
            <a href="/favourites" data-link="/favourites" class="icon-pill-btn ${currentUrl === '/favourites' ? 'active' : ''}" title="Favourites">
              ${U.Icons.heart(false, 16)}
              <span class="pill-label">Favourites</span>
              <span class="pill-count" data-fav-count>${state.favourites.length}</span>
            </a>
            <a href="/cart" data-link="/cart" class="icon-pill-btn ${currentUrl === '/cart' ? 'active' : ''}" title="Cart">
              ${U.Icons.cart(16)}
              <span class="pill-label">Cart</span>
              <span class="pill-count" data-cart-count>${state.cart.length}</span>
            </a>
            <button type="button" class="mobile-menu-btn" id="mobile-menu-toggle" aria-label="Open menu">
              ${U.Icons.menu(19)}
            </button>
          </div>
        </div>

        <div class="mobile-drawer ${state.mobileDrawerOpen ? 'open' : ''}" id="mobile-drawer">
          <form class="hero-search-bar" id="mobile-drawer-search" style="margin-bottom:10px;">
            <div class="search-input-wrap">
              ${U.Icons.search(16)}
              <input type="text" id="mobile-search-input" class="input-control" placeholder="Search VIP digits or series..." />
            </div>
            <button type="submit" class="btn btn-gold btn-sm">Search</button>
          </form>
          <div class="mobile-drawer-links">
            <a href="/" data-link="/" class="mobile-drawer-link"><span>Home</span><span>&rsaquo;</span></a>
            ${cats.map(c => `
              <a href="/series/${U.escapeHtml(c.slug)}" data-link="/series/${U.escapeHtml(c.slug)}" class="mobile-drawer-link">
                <span>${U.escapeHtml(c.name)}</span>
                <span class="series-count-badge">${c.availableCount}</span>
              </a>
            `).join('')}
            <a href="/admin" data-link="/admin" class="mobile-drawer-link"><span>Admin</span><span>&rsaquo;</span></a>
          </div>
        </div>
      </header>

      <main>${bodyHtml}</main>

      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <a href="/" data-link="/" class="brand-logo" style="margin-bottom:12px;">
                ${U.Icons.logoMark(34)}
                <div class="brand-wordmark">
                  <span class="brand-title">${U.escapeHtml(s.businessName || 'NUMBER MANIA')}</span>
                  <span class="brand-sub">${U.escapeHtml(s.tagline || 'Premium VIP Number Marketplace')}</span>
                </div>
              </a>
              <p class="muted" style="font-size:13.5px;max-width:340px;">Curated luxury mobile numbers with verified ownership records, transparent pricing, and direct concierge assistance.</p>
            </div>
            <div>
              <div class="footer-heading">Number Series</div>
              <div class="footer-links">
                ${cats.slice(0, 7).map(c => `<a href="/series/${U.escapeHtml(c.slug)}" data-link="/series/${U.escapeHtml(c.slug)}">${U.escapeHtml(c.name)} (${c.availableCount})</a>`).join('')}
              </div>
            </div>
            <div>
              <div class="footer-heading">Marketplace</div>
              <div class="footer-links">
                <a href="/" data-link="/">Home</a>
                <a href="/series/all-numbers" data-link="/series/all-numbers">All VIP Numbers</a>
                <a href="/favourites" data-link="/favourites">Saved Favourites</a>
                <a href="/cart" data-link="/cart">Shopping Cart</a>
              </div>
            </div>
            <div>
              <div class="footer-heading">Direct Concierge</div>
              <div class="footer-links">
                <a href="${U.buildTelUrl(s.phoneNumber)}">${U.escapeHtml(s.phoneNumber || '')}</a>
                <a href="${U.buildWhatsAppUrl(s.whatsappNumber, 'Hello NUMBER MANIA, I would like assistance choosing a VIP mobile number.')}" target="_blank" rel="noopener">WhatsApp Concierge</a>
                <span>${U.escapeHtml(s.email || '')}</span>
                <span>${U.escapeHtml(s.supportHours || '')}</span>
              </div>
            </div>
          </div>
          <div class="footer-bottom">
            <span>&copy; ${new Date().getFullYear()} ${U.escapeHtml(s.businessName || 'NUMBER MANIA')}. All rights reserved.</span>
            <span>${U.escapeHtml(s.address || '')} · <a href="/admin" data-link="/admin" class="muted" style="text-decoration:underline;">Owner Admin</a></span>
          </div>
        </div>
      </footer>

      <nav class="mobile-bottom-nav" aria-label="Mobile App Navigation">
        <button type="button" class="bottom-nav-item ${currentUrl === '/' ? 'active' : ''}" data-nav-go="/">
          ${U.Icons.home(18)}<span>Home</span>
        </button>
        <button type="button" class="bottom-nav-item ${currentUrl.startsWith('/series/') ? 'active' : ''}" data-nav-go="/series/all-numbers">
          ${U.Icons.grid(18)}<span>Series</span>
        </button>
        <button type="button" class="bottom-nav-item" id="mobile-focus-search">
          ${U.Icons.search(18)}<span>Search</span>
        </button>
        <button type="button" class="bottom-nav-item ${currentUrl === '/favourites' ? 'active' : ''}" data-nav-go="/favourites">
          ${U.Icons.heart(false, 18)}
          <span class="bottom-badge" data-fav-count>${state.favourites.length}</span>
          <span>Saved</span>
        </button>
        <button type="button" class="bottom-nav-item ${currentUrl === '/cart' ? 'active' : ''}" data-nav-go="/cart">
          ${U.Icons.cart(18)}
          <span class="bottom-badge" data-cart-count>${state.cart.length}</span>
          <span>Cart</span>
        </button>
      </nav>
    `;

    // Bind header interactions
    const menuBtn = document.getElementById('mobile-menu-toggle');
    if (menuBtn) {
      menuBtn.addEventListener('click', () => {
        state.mobileDrawerOpen = !state.mobileDrawerOpen;
        document.getElementById('mobile-drawer').classList.toggle('open', state.mobileDrawerOpen);
      });
    }

    const headerSearch = document.getElementById('global-header-search');
    if (headerSearch) {
      headerSearch.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = document.getElementById('global-search-input').value.trim();
        navigate('/series/all-numbers' + (q ? '?search=' + encodeURIComponent(q) : ''));
      });
    }

    const mobileSearch = document.getElementById('mobile-drawer-search');
    if (mobileSearch) {
      mobileSearch.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = document.getElementById('mobile-search-input').value.trim();
        navigate('/series/all-numbers' + (q ? '?search=' + encodeURIComponent(q) : ''));
      });
    }

    document.querySelectorAll('[data-scroll]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const targetId = el.getAttribute('data-scroll');
        if (window.location.pathname !== '/') {
          navigate('/');
          setTimeout(() => {
            const target = document.getElementById(targetId);
            if (target) target.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        } else {
          const target = document.getElementById(targetId);
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        }
      });
    });

    document.querySelectorAll('[data-nav-go]').forEach(btn => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav-go')));
    });

    const mobileFocusSearch = document.getElementById('mobile-focus-search');
    if (mobileFocusSearch) {
      mobileFocusSearch.addEventListener('click', () => {
        state.mobileDrawerOpen = true;
        const dr = document.getElementById('mobile-drawer');
        if (dr) {
          dr.classList.add('open');
          const inp = document.getElementById('mobile-search-input');
          if (inp) inp.focus();
        }
      });
    }
  }

  // --- HOMEPAGE ---
  async function renderHomePage() {
    const [featuredRes, recentRes] = await Promise.all([
      U.apiFetch('/api/numbers?featured=true&sort=featured'),
      U.apiFetch('/api/numbers?sort=recent')
    ]);

    const featured = (featuredRes.numbers || []).slice(0, 6);
    const recent = (recentRes.numbers || []).slice(0, 6);
    const showcaseTop = featured.slice(0, 3);
    const s = state.settings || {};
    const cats = state.categories || [];
    const cols = state.collections || [];

    const bodyHtml = `
      <!-- 4. HERO SECTION & 3. SEARCH BAR -->
      <section class="hero-section">
        <div class="container hero-grid">
          <div>
            <div class="eyebrow">Signature Luxury Telecom Vault</div>
            <h1 class="hero-title">Find Your Perfect VIP Number</h1>
            <p class="hero-subtitle">Explore exclusive numbers. Choose the one that defines you.</p>

            <form class="hero-search-bar" id="hero-search-form">
              <div class="search-input-wrap">
                ${U.Icons.search(18)}
                <input type="text" id="hero-search-input" class="input-control" placeholder="Search digits (9876, 0000, 5555) or series..." />
              </div>
              <button type="submit" class="btn btn-gold">Search Vault</button>
            </form>

            <div class="hero-cta-group">
              <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold">Explore Numbers</a>
              <a href="#categories-section" class="btn btn-outline" data-scroll="categories-section">Browse Categories</a>
              <a href="#contact-section" class="btn btn-surface" data-scroll="contact-section">Contact Us</a>
            </div>
          </div>

          <div class="hero-showcase-card">
            <div class="showcase-header">
              <span>Live Vault Highlights</span>
              <a href="/series/all-numbers" data-link="/series/all-numbers" style="color:var(--gold);">View All &rarr;</a>
            </div>
            <div class="showcase-mini-list">
              ${showcaseTop.length === 0 ? '<p class="muted">No available highlights right now.</p>' : showcaseTop.map(n => `
                <a href="/number/${U.escapeHtml(n.id)}" data-link="/number/${U.escapeHtml(n.id)}" class="showcase-mini-item">
                  <div>
                    <div class="showcase-mini-num">${U.escapeHtml(n.formattedNumber)}</div>
                    <div class="muted" style="font-size:12px;">${U.escapeHtml(n.categoryName)}${n.operatorName ? ' · ' + U.escapeHtml(n.operatorName) : ''}</div>
                  </div>
                  <div class="showcase-mini-price">${U.formatPrice(n.price)}</div>
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- 5. ALL NUMBER SERIES / CATEGORIES -->
      <section class="section" id="categories-section">
        <div class="container">
          <div class="section-header">
            <div>
              <h2 class="section-title">Exclusive Number Series</h2>
              <p class="section-desc">Dedicated series pages curated by pattern, symmetry, and rarity.</p>
            </div>
            <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-outline btn-sm">Explore All Series</a>
          </div>
          <div class="series-grid">
            ${cats.map(c => `
              <a href="/series/${U.escapeHtml(c.slug)}" data-link="/series/${U.escapeHtml(c.slug)}" class="series-card">
                <div>
                  <div class="series-card-top">
                    <h3 class="series-title">${U.escapeHtml(c.name)}</h3>
                    <span class="series-count-badge">${c.availableCount} Available</span>
                  </div>
                  <p class="series-desc" style="margin-top:10px;">${U.escapeHtml(c.description || 'Explore curated listings in this series.')}</p>
                </div>
                <span class="series-cta">Browse Series ${U.Icons.arrowRight(14)}</span>
              </a>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- 6. FEATURED VIP NUMBERS -->
      <section class="section section-alt" id="featured-section">
        <div class="container">
          <div class="section-header">
            <div>
              <h2 class="section-title">Featured VIP Numbers</h2>
              <p class="section-desc">Flagship numbers selected for unmistakable distinction and recall.</p>
            </div>
            <a href="/series/all-numbers?featured=true" data-link="/series/all-numbers?featured=true" class="btn btn-outline btn-sm">View All Featured</a>
          </div>
          ${featured.length === 0 ? '<div class="empty-state">No featured numbers available right now.</div>' : `
            <div class="numbers-grid" id="home-featured-grid">
              ${featured.map(renderNumberCard).join('')}
            </div>
          `}
        </div>
      </section>

      <!-- 7. RECENTLY ADDED NUMBERS -->
      <section class="section" id="recent-section">
        <div class="container">
          <div class="section-header">
            <div>
              <h2 class="section-title">Recently Added Numbers</h2>
              <p class="section-desc">Fresh acquisitions just added to the NUMBER MANIA vault.</p>
            </div>
            <a href="/series/all-numbers?sort=recent" data-link="/series/all-numbers?sort=recent" class="btn btn-outline btn-sm">View Latest Additions</a>
          </div>
          ${recent.length === 0 ? '<div class="empty-state">No recent listings available.</div>' : `
            <div class="numbers-grid" id="home-recent-grid">
              ${recent.map(renderNumberCard).join('')}
            </div>
          `}
        </div>
      </section>

      <!-- 8. SPECIAL COLLECTIONS -->
      ${cols.length > 0 ? `
        <section class="section section-alt" id="collections-section">
          <div class="container">
            <div class="section-header">
              <div>
                <h2 class="section-title">Special Collections</h2>
                <p class="section-desc">Themed editions grouped by numeric architecture and collector appeal.</p>
              </div>
            </div>
            <div class="collections-grid">
              ${cols.map(col => `
                <div class="collection-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <h3 style="font-size:21px;color:var(--gold-champagne);">${U.escapeHtml(col.name)}</h3>
                    <span class="series-count-badge">${col.count} Available</span>
                  </div>
                  <div style="display:grid;gap:8px;">
                    ${(col.previewNumbers || []).map(p => `
                      <a href="/number/${U.escapeHtml(p.id)}" data-link="/number/${U.escapeHtml(p.id)}" class="collection-preview-row">
                        <strong style="letter-spacing:0.04em;">${U.escapeHtml(p.formattedNumber)}</strong>
                        <span class="gold-text" style="font-weight:600;">${U.formatPrice(p.price)}</span>
                      </a>
                    `).join('')}
                  </div>
                  <a href="/series/all-numbers?collection=${encodeURIComponent(col.name)}" data-link="/series/all-numbers?collection=${encodeURIComponent(col.name)}" class="btn btn-outline btn-sm">Explore ${U.escapeHtml(col.name)}</a>
                </div>
              `).join('')}
            </div>
          </div>
        </section>
      ` : ''}

      <!-- 9. ABOUT NUMBER MANIA -->
      <section class="section" id="about-section">
        <div class="container two-col-grid" style="align-items:center;">
          <div>
            <div class="eyebrow">About NUMBER MANIA</div>
            <h2 class="section-title" style="margin-bottom:14px;">A Luxury Standard in Signature Mobile Identity</h2>
            <p class="muted" style="margin-bottom:14px;">NUMBER MANIA curates rare, high-recall mobile numbers for entrepreneurs, executives, and collectors who value prestige and clarity. Every number in our inventory is individually verified, transparently priced, and backed by dedicated transfer guidance.</p>
            <p class="muted">Whether you are seeking a commanding 0000 ending, a rhythmic repeating sequence, or an ultra-rare penta pattern, our concierge team guides you from selection through activation.</p>
          </div>
          <div class="pillar-list">
            <div class="pillar-item">
              <span class="pillar-icon">${U.Icons.shield(20)}</span>
              <div>
                <strong style="color:var(--gold-champagne);">Verified Inventory &amp; Real-Time Availability</strong>
                <div class="muted" style="font-size:13.5px;">Live inventory tracking guarantees every Available listing is genuinely open for reservation or immediate purchase.</div>
              </div>
            </div>
            <div class="pillar-item">
              <span class="pillar-icon">${U.Icons.check(20)}</span>
              <div>
                <strong style="color:var(--gold-champagne);">Seamless Transfer Concierge</strong>
                <div class="muted" style="font-size:13.5px;">Direct WhatsApp and telephone assistance for documentation, porting codes (UPC), and ownership handover.</div>
              </div>
            </div>
            <div class="pillar-item">
              <span class="pillar-icon">${U.Icons.phone(20)}</span>
              <div>
                <strong style="color:var(--gold-champagne);">Direct Owner Accountability</strong>
                <div class="muted" style="font-size:13.5px;">Zero middleman guesswork — speak directly with the NUMBER MANIA desk for bespoke requests and bulk corporate suites.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 10. CONTACT SECTION -->
      <section class="section section-alt" id="contact-section">
        <div class="container two-col-grid">
          <div class="panel-card">
            <div class="eyebrow">Direct Concierge</div>
            <h2 class="section-title" style="font-size:28px;">Speak With Us Directly</h2>
            <p class="muted" style="font-size:14px;">Connect instantly via WhatsApp or telephone, or leave an enquiry for tailored VIP recommendations.</p>

            <div class="contact-channels">
              <div class="contact-channel-item">
                <div>
                  <div class="muted" style="font-size:12px;">WhatsApp Desk</div>
                  <strong>+${U.escapeHtml(s.whatsappNumber || '')}</strong>
                </div>
                <a href="${U.buildWhatsAppUrl(s.whatsappNumber, 'Hello NUMBER MANIA, I would like to enquire about VIP mobile numbers.')}" target="_blank" rel="noopener" class="btn btn-gold btn-sm">
                  ${U.Icons.whatsapp(15)} WhatsApp
                </a>
              </div>
              <div class="contact-channel-item">
                <div>
                  <div class="muted" style="font-size:12px;">Telephone Line</div>
                  <strong>${U.escapeHtml(s.phoneNumber || '')}</strong>
                </div>
                <a href="${U.buildTelUrl(s.phoneNumber)}" class="btn btn-outline btn-sm">
                  ${U.Icons.phone(15)} Call Now
                </a>
              </div>
              <div class="contact-channel-item">
                <div>
                  <div class="muted" style="font-size:12px;">Email &amp; Hours</div>
                  <div><strong>${U.escapeHtml(s.email || '')}</strong></div>
                  <div class="muted" style="font-size:12.5px;">${U.escapeHtml(s.supportHours || '')}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="panel-card">
            <h3 style="font-size:22px;margin-bottom:6px;">Send a Private Enquiry</h3>
            <p class="muted" style="font-size:13.5px;margin-top:0;">Our team responds promptly to bespoke number requests and reservation queries.</p>
            <div id="home-enquiry-alert" class="alert-banner" style="display:none;margin-bottom:14px;"></div>
            <form id="home-enquiry-form" class="form-grid">
              <div class="form-row-2">
                <div>
                  <label class="field-label" for="he-name">Your Name *</label>
                  <input id="he-name" class="input-control" required placeholder="Full name" />
                </div>
                <div>
                  <label class="field-label" for="he-phone">Mobile Number *</label>
                  <input id="he-phone" class="input-control" required placeholder="+91 ..." />
                </div>
              </div>
              <div>
                <label class="field-label" for="he-email">Email (Optional)</label>
                <input id="he-email" class="input-control" type="email" placeholder="you@domain.com" />
              </div>
              <div>
                <label class="field-label" for="he-msg">Preferred Series or Message</label>
                <textarea id="he-msg" class="input-control" placeholder="Tell us the digits, budget, or series you are looking for..."></textarea>
              </div>
              <button type="submit" class="btn btn-gold">Submit Enquiry</button>
            </form>
          </div>
        </div>
      </section>
    `;

    renderHeaderAndFooterShell('/', bodyHtml);

    const featGrid = document.getElementById('home-featured-grid');
    if (featGrid) bindNumberCardActions(featGrid);
    const recGrid = document.getElementById('home-recent-grid');
    if (recGrid) bindNumberCardActions(recGrid);

    document.getElementById('hero-search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('hero-search-input').value.trim();
      navigate('/series/all-numbers' + (q ? '?search=' + encodeURIComponent(q) : ''));
    });

    document.getElementById('home-enquiry-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('home-enquiry-alert');
      alertBox.style.display = 'none';
      alertBox.className = 'alert-banner';
      try {
        const res = await U.apiFetch('/api/enquiries', {
          method: 'POST',
          body: {
            name: document.getElementById('he-name').value,
            phone: document.getElementById('he-phone').value,
            email: document.getElementById('he-email').value,
            message: document.getElementById('he-msg').value,
            source: 'Homepage Contact'
          }
        });
        alertBox.textContent = 'Enquiry ' + res.enquiry.id + ' received. Our concierge team will reach out shortly.';
        alertBox.style.display = 'block';
        e.target.reset();
        U.showToast('Enquiry submitted successfully.');
      } catch (err) {
        alertBox.className = 'alert-banner error';
        alertBox.textContent = err.message;
        alertBox.style.display = 'block';
      }
    });
  }

  // --- SEPARATE SERIES / CATEGORY PAGE ---
  async function renderSeriesPage(slug) {
    const params = new URLSearchParams(window.location.search);
    const category = state.categories.find(c => c.slug === slug);

    if (!category) {
      renderHeaderAndFooterShell('/series/' + slug, `
        <section class="section">
          <div class="container">
            <div class="empty-state">
              <h1 style="font-size:28px;margin-bottom:8px;">Series Not Found</h1>
              <p>This number series does not exist or is currently inactive.</p>
              <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold btn-sm" style="margin-top:12px;">Browse All Numbers</a>
            </div>
          </div>
        </section>
      `);
      return;
    }

    const filterState = {
      search: params.get('search') || '',
      minPrice: params.get('minPrice') || '',
      maxPrice: params.get('maxPrice') || '',
      operator: params.get('operator') || '',
      status: params.get('status') || '',
      featured: params.get('featured') === 'true',
      collection: params.get('collection') || '',
      sort: params.get('sort') || 'featured',
      includeSold: params.get('includeSold') === 'true'
    };

    const queryUrl = buildSeriesApiQuery(slug, filterState);
    const res = await U.apiFetch(queryUrl);
    const numbers = res.numbers || [];

    const operators = Array.from(new Set(numbers.map(n => n.operatorName).filter(Boolean))).sort();

    const bodyHtml = `
      <section class="section" style="padding-top:34px;">
        <div class="container">
          <div class="breadcrumb">
            <a href="/" data-link="/">Home</a>
            <span>/</span>
            <a href="/series/all-numbers" data-link="/series/all-numbers">Series</a>
            <span>/</span>
            <span class="gold-text">${U.escapeHtml(category.name)}</span>
          </div>

          <div class="section-header" style="margin-bottom:20px;">
            <div>
              <h1 class="section-title">${U.escapeHtml(category.name)}</h1>
              <p class="section-desc">${U.escapeHtml(category.description || '')}</p>
            </div>
            <div class="series-count-badge" style="font-size:13px;padding:7px 14px;">
              ${category.availableCount} Available Listing${category.availableCount === 1 ? '' : 's'}
            </div>
          </div>

          <!-- Category Pills Switcher -->
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px;">
            ${state.categories.map(c => `
              <a href="/series/${U.escapeHtml(c.slug)}" data-link="/series/${U.escapeHtml(c.slug)}" class="btn btn-xs ${c.slug === slug ? 'btn-gold' : 'btn-surface'}">
                ${U.escapeHtml(c.name)} (${c.availableCount})
              </a>
            `).join('')}
          </div>

          <!-- Search, Filters & Sort -->
          <form class="filter-bar" id="series-filter-form">
            <div>
              <label class="field-label" for="sf-search">Search Digits or Keyword</label>
              <input id="sf-search" class="input-control" value="${U.escapeHtml(filterState.search)}" placeholder="e.g. 9876, 0000" />
            </div>
            <div>
              <label class="field-label" for="sf-min">Min Price</label>
              <input id="sf-min" class="input-control" type="number" min="0" value="${U.escapeHtml(filterState.minPrice)}" placeholder="Any" />
            </div>
            <div>
              <label class="field-label" for="sf-max">Max Price</label>
              <input id="sf-max" class="input-control" type="number" min="0" value="${U.escapeHtml(filterState.maxPrice)}" placeholder="Any" />
            </div>
            <div>
              <label class="field-label" for="sf-status">Availability</label>
              <select id="sf-status" class="input-control">
                <option value="available_only" ${!filterState.includeSold && !filterState.status ? 'selected' : ''}>Available Only</option>
                <option value="all_statuses" ${filterState.includeSold && !filterState.status ? 'selected' : ''}>All (incl. Reserved &amp; Sold)</option>
                <option value="Reserved" ${filterState.status === 'Reserved' ? 'selected' : ''}>Reserved</option>
                <option value="Sold" ${filterState.status === 'Sold' ? 'selected' : ''}>Sold Archive</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="sf-sort">Sort By</label>
              <select id="sf-sort" class="input-control">
                <option value="featured" ${filterState.sort === 'featured' ? 'selected' : ''}>Featured First</option>
                <option value="price_asc" ${filterState.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
                <option value="price_desc" ${filterState.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
                <option value="recent" ${filterState.sort === 'recent' ? 'selected' : ''}>Recently Added</option>
                <option value="number_asc" ${filterState.sort === 'number_asc' ? 'selected' : ''}>Number Ascending</option>
              </select>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="submit" class="btn btn-gold btn-sm">Apply</button>
              <a href="/series/${U.escapeHtml(slug)}" data-link="/series/${U.escapeHtml(slug)}" class="btn btn-surface btn-sm">Reset</a>
            </div>
          </form>

          ${filterState.collection ? `<div class="alert-banner" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;"><span>Filtering Collection: <strong>${U.escapeHtml(filterState.collection)}</strong></span><a href="/series/${U.escapeHtml(slug)}" data-link="/series/${U.escapeHtml(slug)}" class="gold-text">Clear</a></div>` : ''}

          <div id="series-results-container">
            ${numbers.length === 0 ? `
              <div class="empty-state">
                <h3 style="font-size:22px;margin-bottom:8px;">No Matching Numbers</h3>
                <p>Try widening your price range, clearing search digits, or checking another series.</p>
                <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-outline btn-sm" style="margin-top:10px;">Browse All Available Numbers</a>
              </div>
            ` : `
              <div class="numbers-grid" id="series-numbers-grid">
                ${numbers.map(renderNumberCard).join('')}
              </div>
            `}
          </div>
        </div>
      </section>
    `;

    renderHeaderAndFooterShell('/series/' + slug, bodyHtml);
    const grid = document.getElementById('series-numbers-grid');
    if (grid) bindNumberCardActions(grid);

    document.getElementById('series-filter-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = new URLSearchParams();
      const sv = document.getElementById('sf-search').value.trim();
      const minV = document.getElementById('sf-min').value.trim();
      const maxV = document.getElementById('sf-max').value.trim();
      const stMode = document.getElementById('sf-status').value;
      const sortV = document.getElementById('sf-sort').value;

      if (sv) q.set('search', sv);
      if (minV) q.set('minPrice', minV);
      if (maxV) q.set('maxPrice', maxV);
      if (stMode === 'all_statuses') {
        q.set('includeSold', 'true');
      } else if (stMode === 'Reserved' || stMode === 'Sold') {
        q.set('status', stMode);
        q.set('includeSold', 'true');
      }
      if (sortV && sortV !== 'featured') q.set('sort', sortV);
      if (filterState.collection) q.set('collection', filterState.collection);

      const qs = q.toString();
      navigate('/series/' + encodeURIComponent(slug) + (qs ? '?' + qs : ''));
    });
  }

  function buildSeriesApiQuery(slug, f) {
    const q = new URLSearchParams();
    q.set('category', slug);
    if (f.search) q.set('search', f.search);
    if (f.minPrice) q.set('minPrice', f.minPrice);
    if (f.maxPrice) q.set('maxPrice', f.maxPrice);
    if (f.operator) q.set('operator', f.operator);
    if (f.status) q.set('status', f.status);
    if (f.featured) q.set('featured', 'true');
    if (f.collection) q.set('collection', f.collection);
    if (f.sort) q.set('sort', f.sort);
    if (f.includeSold) q.set('includeSold', 'true');
    return '/api/numbers?' + q.toString();
  }

  // --- NUMBER DETAILS PAGE ---
  async function renderNumberDetailPage(id) {
    let n = null;
    try {
      const res = await U.apiFetch('/api/numbers/' + encodeURIComponent(id));
      n = res.number;
    } catch (err) {
      renderHeaderAndFooterShell('/number/' + id, `
        <section class="section">
          <div class="container">
            <div class="empty-state">
              <h1 style="font-size:28px;margin-bottom:8px;">VIP Number Not Found</h1>
              <p>This listing may have been removed or archived.</p>
              <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold btn-sm" style="margin-top:12px;">Explore Available Numbers</a>
            </div>
          </div>
        </section>
      `);
      return;
    }

    const s = state.settings || {};
    const isFav = state.favourites.includes(n.id);
    const inCart = state.cart.includes(n.id);
    const isAvailable = n.status === 'Available';
    const isSoldOrUnavail = n.status === 'Sold' || n.status === 'Unavailable';

    const waText = `Hello ${s.businessName || 'NUMBER MANIA'}, I am interested in VIP number ${n.formattedNumber} (${n.rawNumber}) listed at ${U.formatPrice(n.price)} [ID: ${n.id}].`;

    // Fetch real related numbers in same series
    let related = [];
    try {
      const relRes = await U.apiFetch('/api/numbers?category=' + encodeURIComponent(n.categorySlug) + '&sort=featured');
      related = (relRes.numbers || []).filter(x => x.id !== n.id).slice(0, 3);
    } catch (e) { }

    const bodyHtml = `
      <section class="section" style="padding-top:34px;">
        <div class="container">
          <div class="breadcrumb">
            <a href="/" data-link="/">Home</a>
            <span>/</span>
            <a href="/series/${U.escapeHtml(n.categorySlug)}" data-link="/series/${U.escapeHtml(n.categorySlug)}">${U.escapeHtml(n.categoryName)}</a>
            <span>/</span>
            <span class="gold-text">${U.escapeHtml(n.formattedNumber)}</span>
          </div>

          <div class="detail-layout">
            <div class="detail-hero-card">
              <div class="card-meta-row">
                <a href="/series/${U.escapeHtml(n.categorySlug)}" data-link="/series/${U.escapeHtml(n.categorySlug)}" class="category-chip">${U.escapeHtml(n.categoryName)}</a>
                ${statusBadgeHtml(n.status)}
              </div>

              <div class="detail-vip-number">${U.escapeHtml(n.formattedNumber)}</div>
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
                <span class="muted" style="font-size:13px;">Inventory ID: <strong>${U.escapeHtml(n.id)}</strong></span>
                <button type="button" class="btn btn-surface btn-xs" id="copy-number-btn">${U.Icons.copy(14)} Copy Digits</button>
              </div>

              <div class="detail-price">${U.formatPrice(n.price)}</div>

              ${isSoldOrUnavail ? `
                <div class="alert-banner error" style="margin-bottom:16px;">
                  This number is marked <strong>${U.escapeHtml(n.status.toUpperCase())}</strong>. Add to Cart and new purchase enquiries are disabled.
                </div>
              ` : ''}

              <div class="detail-specs">
                <div class="spec-box">
                  <div class="spec-label">Category</div>
                  <div class="spec-val">${U.escapeHtml(n.categoryName)}</div>
                </div>
                <div class="spec-box">
                  <div class="spec-label">Availability</div>
                  <div class="spec-val">${U.escapeHtml(n.status)}</div>
                </div>
                ${n.operatorName ? `
                  <div class="spec-box">
                    <div class="spec-label">Operator</div>
                    <div class="spec-val">${U.escapeHtml(n.operatorName)}</div>
                  </div>
                ` : ''}
                <div class="spec-box">
                  <div class="spec-label">Date Added</div>
                  <div class="spec-val">${U.formatDate(n.dateAdded)}</div>
                </div>
              </div>

              <div>
                <h3 style="font-size:18px;margin-bottom:6px;">Listing Description</h3>
                <p class="muted" style="margin:0;">${U.escapeHtml(n.description || 'Verified VIP mobile number in our active vault.')}</p>
              </div>

              <div class="detail-actions-grid">
                <button type="button" class="btn ${isFav ? 'btn-outline' : 'btn-surface'}" id="detail-fav-btn">
                  ${U.Icons.heart(isFav, 16)} <span>${isFav ? 'Saved in Favourites' : 'Add to Favourites'}</span>
                </button>
                <button type="button" class="btn ${inCart ? 'btn-outline' : 'btn-gold'}" id="detail-cart-btn" ${!isAvailable ? 'disabled' : ''}>
                  ${U.Icons.cart(16)} <span>${n.status === 'Sold' ? 'SOLD' : (!isAvailable ? n.status : (inCart ? 'Added to Cart' : 'Add to Cart'))}</span>
                </button>
                ${isSoldOrUnavail ? `
                  <button type="button" class="btn btn-outline" disabled>${U.Icons.whatsapp(16)} Enquire on WhatsApp</button>
                ` : `
                  <a href="${U.buildWhatsAppUrl(s.whatsappNumber, waText)}" target="_blank" rel="noopener" class="btn btn-outline">
                    ${U.Icons.whatsapp(16)} Enquire on WhatsApp
                  </a>
                `}
                <a href="${U.buildTelUrl(s.phoneNumber)}" class="btn btn-surface">
                  ${U.Icons.phone(16)} Call Now
                </a>
              </div>
            </div>

            <!-- Direct Enquiry / Callback Form -->
            <div class="panel-card">
              <h2 style="font-size:22px;margin-bottom:6px;">Request Reservation / Callback</h2>
              <p class="muted" style="font-size:13.5px;margin-top:0;">
                ${isSoldOrUnavail ? 'Purchase enquiries are closed for this listing.' : 'Submit your contact details to reserve or enquire directly about ' + U.escapeHtml(n.formattedNumber) + '.'}
              </p>
              <div id="detail-enq-alert" class="alert-banner" style="display:none;margin-bottom:14px;"></div>
              <form id="detail-enquiry-form" class="form-grid">
                <div>
                  <label class="field-label">Your Name *</label>
                  <input id="de-name" class="input-control" required ${isSoldOrUnavail ? 'disabled' : ''} placeholder="Full name" />
                </div>
                <div>
                  <label class="field-label">Phone Number *</label>
                  <input id="de-phone" class="input-control" required ${isSoldOrUnavail ? 'disabled' : ''} placeholder="+91 ..." />
                </div>
                <div>
                  <label class="field-label">Email (Optional)</label>
                  <input id="de-email" class="input-control" type="email" ${isSoldOrUnavail ? 'disabled' : ''} placeholder="you@domain.com" />
                </div>
                <div>
                  <label class="field-label">Message</label>
                  <textarea id="de-msg" class="input-control" ${isSoldOrUnavail ? 'disabled' : ''} placeholder="Preferred callback time or transfer question..."></textarea>
                </div>
                <button type="submit" class="btn btn-gold" ${isSoldOrUnavail ? 'disabled' : ''}>Send Purchase Enquiry</button>
              </form>
            </div>
          </div>

          ${related.length > 0 ? `
            <div style="margin-top:52px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title" style="font-size:26px;">More in ${U.escapeHtml(n.categoryName)}</h2>
                </div>
                <a href="/series/${U.escapeHtml(n.categorySlug)}" data-link="/series/${U.escapeHtml(n.categorySlug)}" class="btn btn-outline btn-sm">View Full Series</a>
              </div>
              <div class="numbers-grid" id="detail-related-grid">
                ${related.map(renderNumberCard).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    renderHeaderAndFooterShell('/number/' + id, bodyHtml);

    const relGrid = document.getElementById('detail-related-grid');
    if (relGrid) bindNumberCardActions(relGrid);

    document.getElementById('copy-number-btn').addEventListener('click', () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(n.rawNumber);
        U.showToast('Copied ' + n.rawNumber + ' to clipboard.');
      }
    });

    document.getElementById('detail-fav-btn').addEventListener('click', () => {
      toggleFavourite(n.id);
      const nowFav = state.favourites.includes(n.id);
      const btn = document.getElementById('detail-fav-btn');
      btn.className = 'btn ' + (nowFav ? 'btn-outline' : 'btn-surface');
      btn.innerHTML = U.Icons.heart(nowFav, 16) + ' <span>' + (nowFav ? 'Saved in Favourites' : 'Add to Favourites') + '</span>';
    });

    const cartBtn = document.getElementById('detail-cart-btn');
    if (cartBtn && !cartBtn.disabled) {
      cartBtn.addEventListener('click', () => {
        addToCart(n);
        if (state.cart.includes(n.id)) {
          cartBtn.className = 'btn btn-outline';
          cartBtn.innerHTML = U.Icons.cart(16) + ' <span>Added to Cart</span>';
        }
      });
    }

    const enqForm = document.getElementById('detail-enquiry-form');
    if (enqForm && !isSoldOrUnavail) {
      enqForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('detail-enq-alert');
        alertBox.style.display = 'none';
        alertBox.className = 'alert-banner';
        try {
          const res = await U.apiFetch('/api/enquiries', {
            method: 'POST',
            body: {
              name: document.getElementById('de-name').value,
              phone: document.getElementById('de-phone').value,
              email: document.getElementById('de-email').value,
              message: document.getElementById('de-msg').value,
              numberId: n.id,
              source: 'Number Detail Page'
            }
          });
          alertBox.textContent = 'Enquiry ' + res.enquiry.id + ' submitted for ' + n.formattedNumber + '.';
          alertBox.style.display = 'block';
          enqForm.reset();
          U.showToast('Enquiry sent.');
        } catch (err) {
          alertBox.className = 'alert-banner error';
          alertBox.textContent = err.message;
          alertBox.style.display = 'block';
        }
      });
    }
  }

  // --- FAVOURITES PAGE ---
  async function renderFavouritesPage() {
    let items = [];
    if (state.favourites.length > 0) {
      const res = await U.apiFetch('/api/numbers?ids=' + encodeURIComponent(state.favourites.join(',')));
      items = res.numbers || [];
    }

    const bodyHtml = `
      <section class="section" style="padding-top:34px;">
        <div class="container">
          <div class="section-header">
            <div>
              <h1 class="section-title">Saved Favourites</h1>
              <p class="section-desc">Your curated shortlist of VIP numbers with live availability.</p>
            </div>
            <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-outline btn-sm">Browse More Numbers</a>
          </div>
          ${items.length === 0 ? `
            <div class="empty-state">
              <h3 style="font-size:22px;margin-bottom:8px;">No Favourites Saved Yet</h3>
              <p>Tap the heart icon on any VIP number to compare your top choices here.</p>
              <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold btn-sm" style="margin-top:12px;">Explore VIP Numbers</a>
            </div>
          ` : `
            <div class="numbers-grid" id="fav-grid">
              ${items.map(renderNumberCard).join('')}
            </div>
          `}
        </div>
      </section>
    `;

    renderHeaderAndFooterShell('/favourites', bodyHtml);
    const grid = document.getElementById('fav-grid');
    if (grid) bindNumberCardActions(grid);
  }

  // --- CART & CHECKOUT PAGE ---
  async function renderCartPage() {
    let items = [];
    if (state.cart.length > 0) {
      const res = await U.apiFetch('/api/numbers?ids=' + encodeURIComponent(state.cart.join(',')));
      items = res.numbers || [];
    }

    const s = state.settings || {};
    const validAvailable = items.filter(i => i.status === 'Available');
    const unavailableItems = items.filter(i => i.status !== 'Available');
    const total = validAvailable.reduce((acc, i) => acc + Number(i.price || 0), 0);

    const waCartMsg = validAvailable.length > 0
      ? `Hello ${s.businessName || 'NUMBER MANIA'}, I would like to purchase the following VIP numbers from my cart:\n` +
        validAvailable.map(i => `• ${i.formattedNumber} (${U.formatPrice(i.price)})`).join('\n') +
        `\nTotal: ${U.formatPrice(total)}`
      : '';

    const bodyHtml = `
      <section class="section" style="padding-top:34px;">
        <div class="container">
          <div class="section-header">
            <div>
              <h1 class="section-title">Your VIP Number Cart</h1>
              <p class="section-desc">Reserve numbers immediately or connect via WhatsApp for direct transfer assistance.</p>
            </div>
            <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-outline btn-sm">Continue Browsing</a>
          </div>

          <div id="order-confirmation-box"></div>

          ${items.length === 0 ? `
            <div class="empty-state" id="empty-cart-box">
              <h3 style="font-size:22px;margin-bottom:8px;">Your Cart Is Empty</h3>
              <p>Select any Available VIP number to reserve or order it here.</p>
              <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold btn-sm" style="margin-top:12px;">Explore VIP Numbers</a>
            </div>
          ` : `
            <div class="cart-layout" id="cart-active-layout">
              <div style="display:grid;gap:12px;">
                ${unavailableItems.length > 0 ? `
                  <div class="alert-banner error">
                    ${unavailableItems.length} item(s) in your cart are no longer Available (marked Reserved/Sold). Please remove them before placing your order.
                  </div>
                ` : ''}
                ${items.map(item => `
                  <div class="cart-item-row">
                    <div>
                      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                        <span class="category-chip">${U.escapeHtml(item.categoryName)}</span>
                        ${statusBadgeHtml(item.status)}
                      </div>
                      <a href="/number/${U.escapeHtml(item.id)}" data-link="/number/${U.escapeHtml(item.id)}" style="font-size:22px;font-weight:700;letter-spacing:0.04em;">
                        ${U.escapeHtml(item.formattedNumber)}
                      </a>
                    </div>
                    <div style="display:flex;align-items:center;gap:14px;">
                      <strong class="gold-text" style="font-size:19px;">${U.formatPrice(item.price)}</strong>
                      <button type="button" class="btn btn-danger btn-xs" data-remove-cart="${U.escapeHtml(item.id)}">Remove</button>
                    </div>
                  </div>
                `).join('')}
              </div>

              <div class="panel-card">
                <h2 style="font-size:22px;margin-bottom:14px;">Order &amp; Reservation Summary</h2>
                <div style="display:flex;justify-content:space-between;padding:12px 0;border-top:1px solid var(--border-gold);border-bottom:1px solid var(--border-gold);margin-bottom:18px;">
                  <span>Available Numbers (${validAvailable.length})</span>
                  <strong class="gold-text" style="font-size:22px;">${U.formatPrice(total)}</strong>
                </div>

                <div id="cart-checkout-err" class="alert-banner error" style="display:none;margin-bottom:14px;"></div>

                <form id="cart-checkout-form" class="form-grid">
                  <div><label class="field-label">Full Name *</label><input id="co-name" class="input-control" required placeholder="Your full name" /></div>
                  <div><label class="field-label">Contact Phone *</label><input id="co-phone" class="input-control" required placeholder="+91 ..." /></div>
                  <div class="form-row-2">
                    <div><label class="field-label">Email</label><input id="co-email" class="input-control" type="email" placeholder="Optional" /></div>
                    <div><label class="field-label">City</label><input id="co-city" class="input-control" placeholder="Optional" /></div>
                  </div>
                  <div><label class="field-label">Delivery / Activation Notes</label><textarea id="co-notes" class="input-control" placeholder="Preferred operator or activation instructions..."></textarea></div>
                  <button type="submit" class="btn btn-gold" ${validAvailable.length === 0 || unavailableItems.length > 0 ? 'disabled' : ''}>
                    Place Order &amp; Reserve Number(s)
                  </button>
                  ${validAvailable.length > 0 ? `
                    <a href="${U.buildWhatsAppUrl(s.whatsappNumber, waCartMsg)}" target="_blank" rel="noopener" class="btn btn-outline">
                      ${U.Icons.whatsapp(16)} Enquire Cart on WhatsApp
                    </a>
                  ` : ''}
                  <a href="${U.buildTelUrl(s.phoneNumber)}" class="btn btn-surface">
                    ${U.Icons.phone(16)} Call Concierge Now
                  </a>
                </form>
              </div>
            </div>
          `}
        </div>
      </section>
    `;

    renderHeaderAndFooterShell('/cart', bodyHtml);

    document.querySelectorAll('[data-remove-cart]').forEach(btn => {
      btn.addEventListener('click', () => {
        removeFromCart(btn.getAttribute('data-remove-cart'));
        renderCartPage();
      });
    });

    const coForm = document.getElementById('cart-checkout-form');
    if (coForm) {
      coForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('cart-checkout-err');
        errBox.style.display = 'none';
        try {
          const res = await U.apiFetch('/api/orders', {
            method: 'POST',
            body: {
              name: document.getElementById('co-name').value,
              phone: document.getElementById('co-phone').value,
              email: document.getElementById('co-email').value,
              city: document.getElementById('co-city').value,
              notes: document.getElementById('co-notes').value,
              numberIds: validAvailable.map(i => i.id)
            }
          });
          clearCart();
          await refreshBootstrap();
          const ord = res.order;
          const confBox = document.getElementById('order-confirmation-box');
          const activeLayout = document.getElementById('cart-active-layout');
          if (activeLayout) activeLayout.style.display = 'none';
          confBox.innerHTML = `
            <div class="panel-card" style="border-color:var(--gold);max-width:680px;margin:0 auto;">
              <div class="eyebrow">Order Confirmed</div>
              <h2 style="font-size:28px;margin-bottom:8px;">Thank You, ${U.escapeHtml(ord.customerName)}</h2>
              <p class="muted">Order Reference: <strong class="gold-text">${U.escapeHtml(ord.id)}</strong> · Status: <strong>${U.escapeHtml(ord.status)}</strong></p>
              <p class="muted">Your selected VIP number(s) have been reserved exclusively for you. Our concierge will contact <strong>${U.escapeHtml(ord.phone)}</strong> to complete activation.</p>
              <div style="display:grid;gap:8px;margin:18px 0;">
                ${ord.items.map(it => `<div class="collection-preview-row"><strong>${U.escapeHtml(it.formattedNumber)}</strong><span class="gold-text">${U.formatPrice(it.price)}</span></div>`).join('')}
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <a href="/series/all-numbers" data-link="/series/all-numbers" class="btn btn-gold btn-sm">Browse More Numbers</a>
                <a href="${U.buildWhatsAppUrl(s.whatsappNumber, 'Hello NUMBER MANIA, I just placed Order ' + ord.id + ' and would like to proceed with activation.')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Confirm on WhatsApp</a>
              </div>
            </div>
          `;
          U.showToast('Order ' + ord.id + ' placed successfully!');
        } catch (err) {
          errBox.textContent = err.message;
          errBox.style.display = 'block';
        }
      });
    }
  }

  // --- ROUTER ---
  async function route() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';

    if (path === '/admin' || path.startsWith('/admin/')) {
      if (path !== '/admin') {
        window.history.replaceState({}, '', '/admin');
      }
      if (window.NM.renderAdminRoute) {
        await window.NM.renderAdminRoute();
      }
      return;
    }

    try {
      await refreshBootstrap();
    } catch (e) {
      document.getElementById('app').innerHTML = `<div class="empty-state" style="margin:40px;">Unable to connect to NUMBER MANIA server.</div>`;
      return;
    }

    if (path === '/') {
      await renderHomePage();
    } else if (path.startsWith('/series/')) {
      const slug = decodeURIComponent(path.slice('/series/'.length));
      await renderSeriesPage(slug);
    } else if (path.startsWith('/number/')) {
      const id = decodeURIComponent(path.slice('/number/'.length));
      await renderNumberDetailPage(id);
    } else if (path === '/favourites') {
      await renderFavouritesPage();
    } else if (path === '/cart') {
      await renderCartPage();
    } else {
      await renderHomePage();
    }

    window.scrollTo(0, 0);
  }

  // Boot
  (async function init() {
    try {
      await fetch('/api/track-visit', { method: 'POST', credentials: 'same-origin' });
    } catch (e) { }
    await route();
  })();
})();

(function () {
  window.NM = window.NM || {};

  function getU() { return window.NM.utils; }

  const adminState = {
    checkedAuth: false,
    authenticated: false,
    admin: null,
    tab: 'overview',
    overview: null,
    numbers: [],
    categories: [],
    enquiries: [],
    orders: [],
    customers: [],
    settings: null,
    invSearch: '',
    invStatusFilter: 'active', // active, all, archived, Available, Reserved, Sold, Unavailable
    invCategoryFilter: '',
    lastImportResult: null
  };

  async function renderAdminRoute(subPath) {
    const U = getU();
    const app = document.getElementById('app');

    // Check auth with server
    try {
      const me = await U.apiFetch('/api/auth/me');
      adminState.authenticated = !!me.authenticated;
      adminState.admin = me.admin || null;
    } catch (e) {
      adminState.authenticated = false;
      adminState.admin = null;
    }
    adminState.checkedAuth = true;

    if (!adminState.authenticated) {
      renderLoginScreen(app);
      return;
    }

    if (subPath && ['overview', 'inventory', 'sold', 'categories', 'bulk', 'orders', 'enquiries', 'customers', 'settings'].includes(subPath)) {
      adminState.tab = subPath;
    }

    await loadAdminData();
    renderDashboardShell(app);
  }

  function renderLoginScreen(app) {
    const U = getU();
    app.innerHTML = `
      <div class="login-wrapper">
        <div class="login-card">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
            ${U.Icons.logoMark(42)}
            <div>
              <div class="brand-title" style="font-size:18px;">NUMBER MANIA</div>
              <div class="brand-sub">Authorized Owner Vault</div>
            </div>
          </div>
          <h1 style="font-size:26px;margin-bottom:8px;">Admin Sign In</h1>
          <p class="muted" style="font-size:13.5px;margin:0 0 22px;">Protected inventory, orders, enquiries &amp; category management console.</p>
          <div id="admin-login-error" class="alert-banner error" style="display:none;margin-bottom:14px;"></div>
          <form id="admin-login-form" class="form-grid">
            <div>
              <label class="field-label" for="adm-user">Username</label>
              <input class="input-control" id="adm-user" name="username" type="text" autocomplete="username" required placeholder="Enter admin username" />
            </div>
            <div>
              <label class="field-label" for="adm-pass">Password</label>
              <div style="position:relative;">
                <input class="input-control" id="adm-pass" name="password" type="password" autocomplete="current-password" required placeholder="Enter password" style="padding-right:64px;" />
                <button type="button" id="toggle-pass-btn" class="btn btn-surface btn-xs" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);">Show</button>
              </div>
            </div>
            <button type="submit" class="btn btn-gold" style="width:100%;margin-top:4px;">Sign In to Dashboard</button>
          </form>
          <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-gold);display:flex;justify-content:space-between;align-items:center;">
            <a href="/" data-link="/" class="muted" style="font-size:13px;">&larr; Return to Storefront</a>
            <span class="muted" style="font-size:12px;">Session Protected</span>
          </div>
        </div>
      </div>
    `;

    const passInput = document.getElementById('adm-pass');
    const toggleBtn = document.getElementById('toggle-pass-btn');
    toggleBtn.addEventListener('click', () => {
      const hidden = passInput.type === 'password';
      passInput.type = hidden ? 'text' : 'password';
      toggleBtn.textContent = hidden ? 'Hide' : 'Show';
    });

    const form = document.getElementById('admin-login-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('admin-login-error');
      errBox.style.display = 'none';
      const username = document.getElementById('adm-user').value.trim();
      const password = passInput.value;
      try {
        const res = await U.apiFetch('/api/auth/login', {
          method: 'POST',
          body: { username, password }
        });
        adminState.authenticated = true;
        adminState.admin = res.admin;
        U.showToast('Signed in to NUMBER MANIA Admin.');
        window.NM.navigate('/admin');
      } catch (err) {
        errBox.textContent = err.message || 'Authentication failed.';
        errBox.style.display = 'block';
      }
    });
  }

  async function loadAdminData() {
    const U = getU();
    const [ov, nums, cats, enqs, ords, custs, sett] = await Promise.all([
      U.apiFetch('/api/admin/overview'),
      U.apiFetch('/api/admin/numbers'),
      U.apiFetch('/api/admin/categories'),
      U.apiFetch('/api/admin/enquiries'),
      U.apiFetch('/api/admin/orders'),
      U.apiFetch('/api/admin/customers'),
      U.apiFetch('/api/admin/settings')
    ]);
    adminState.overview = ov.overview;
    adminState.numbers = nums.numbers || [];
    adminState.categories = cats.categories || [];
    adminState.enquiries = enqs.enquiries || [];
    adminState.orders = ords.orders || [];
    adminState.customers = custs.customers || [];
    adminState.settings = sett.settings;
    if (window.NM.state) {
      window.NM.state.settings = sett.settings;
    }
  }

  function renderDashboardShell(app) {
    const U = getU();
    const ov = adminState.overview || {};
    const navItems = [
      { id: 'overview', label: 'Overview', badge: '' },
      { id: 'inventory', label: 'Number Inventory', badge: ov.totalNumbers || 0 },
      { id: 'sold', label: 'Sold History', badge: ov.soldNumbers || 0 },
      { id: 'categories', label: 'Categories', badge: ov.totalCategories || 0 },
      { id: 'bulk', label: 'Bulk Import / Export', badge: '' },
      { id: 'orders', label: 'Orders', badge: ov.pendingOrders ? ov.pendingOrders + ' new' : (ov.totalOrders || 0) },
      { id: 'enquiries', label: 'Enquiries', badge: ov.newEnquiries ? ov.newEnquiries + ' new' : (ov.totalEnquiries || 0) },
      { id: 'customers', label: 'Customers', badge: ov.totalCustomers || 0 },
      { id: 'settings', label: 'Settings', badge: '' }
    ];

    app.innerHTML = `
      <div class="admin-shell">
        <aside class="admin-sidebar">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <a href="/" data-link="/" class="brand-logo">
                ${U.Icons.logoMark(34)}
                <div class="brand-wordmark">
                  <span class="brand-title" style="font-size:15px;">NUMBER MANIA</span>
                  <span class="brand-sub">Admin Console</span>
                </div>
              </a>
            </div>
            <nav class="admin-nav">
              ${navItems.map(item => `
                <button class="admin-nav-btn ${adminState.tab === item.id ? 'active' : ''}" data-admin-tab="${item.id}">
                  <span>${U.escapeHtml(item.label)}</span>
                  ${item.badge !== '' ? `<span class="series-count-badge">${U.escapeHtml(item.badge)}</span>` : ''}
                </button>
              `).join('')}
            </nav>
          </div>
          <div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border-gold);display:grid;gap:10px;">
            <div style="font-size:12.5px;">
              <div class="gold-text" style="font-weight:600;">${U.escapeHtml(adminState.admin ? adminState.admin.displayName : 'Administrator')}</div>
              <div class="muted">${U.escapeHtml(adminState.admin ? '@' + adminState.admin.username : '')}</div>
            </div>
            <div style="display:flex;gap:8px;">
              <a href="/" data-link="/" class="btn btn-surface btn-sm" style="flex:1;">Storefront</a>
              <button id="admin-logout-btn" class="btn btn-danger btn-sm">Sign Out</button>
            </div>
          </div>
        </aside>
        <main class="admin-main" id="admin-tab-content"></main>
      </div>
    `;

    app.querySelectorAll('[data-admin-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        adminState.tab = btn.getAttribute('data-admin-tab');
        renderDashboardShell(app);
      });
    });

    document.getElementById('admin-logout-btn').addEventListener('click', async () => {
      await U.apiFetch('/api/auth/logout', { method: 'POST' });
      adminState.authenticated = false;
      adminState.admin = null;
      U.showToast('Signed out.');
      window.NM.navigate('/admin');
    });

    const content = document.getElementById('admin-tab-content');
    switch (adminState.tab) {
      case 'overview': renderOverviewTab(content); break;
      case 'inventory': renderInventoryTab(content); break;
      case 'sold': renderSoldTab(content); break;
      case 'categories': renderCategoriesTab(content); break;
      case 'bulk': renderBulkTab(content); break;
      case 'orders': renderOrdersTab(content); break;
      case 'enquiries': renderEnquiriesTab(content); break;
      case 'customers': renderCustomersTab(content); break;
      case 'settings': renderSettingsTab(content); break;
    }
  }

  function renderOverviewTab(el) {
    const U = getU();
    const ov = adminState.overview || {};
    const cur = (adminState.settings && adminState.settings.currencySymbol) || '₹';
    const activities = ov.recentActivities || [];

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Vault Overview</h1>
          <p class="section-desc">Live inventory, sales, enquiries, and storefront activity.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button class="btn btn-gold btn-sm" id="ov-add-num-btn">+ Add VIP Number</button>
          <button class="btn btn-outline btn-sm" id="ov-bulk-btn">Bulk Import / Export</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Numbers</div><div class="kpi-value">${ov.totalNumbers || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Available Numbers</div><div class="kpi-value">${ov.availableNumbers || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Sold Numbers</div><div class="kpi-value">${ov.soldNumbers || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Reserved Numbers</div><div class="kpi-value">${ov.reservedNumbers || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Categories</div><div class="kpi-value">${ov.totalCategories || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Enquiries</div><div class="kpi-value">${ov.totalEnquiries || 0}</div></div>
        <div class="kpi-card"><div class="kpi-label">Visitors / Leads</div><div class="kpi-value">${ov.totalVisitors || 0} <span class="muted" style="font-size:15px;">/ ${ov.totalLeads || 0}</span></div></div>
        <div class="kpi-card"><div class="kpi-label">Available Vault Value</div><div class="kpi-value" style="font-size:21px;">${U.formatPrice(ov.inventoryValue || 0, cur)}</div></div>
      </div>

      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="font-size:20px;">Recent Activity</h2>
          <span class="muted" style="font-size:12.5px;">Live audit trail</span>
        </div>
        ${activities.length === 0 ? '<p class="muted">No activity recorded yet.</p>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Event</th><th>Details</th><th>Actor</th><th>Time</th></tr></thead>
              <tbody>
                ${activities.map(a => `
                  <tr>
                    <td><strong class="gold-text">${U.escapeHtml(a.title)}</strong></td>
                    <td>${U.escapeHtml(a.detail)}</td>
                    <td class="muted">${U.escapeHtml(a.actor)}</td>
                    <td class="muted" style="white-space:nowrap;">${U.formatDateTime(a.timestamp)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    document.getElementById('ov-add-num-btn').addEventListener('click', () => openNumberModal(null));
    document.getElementById('ov-bulk-btn').addEventListener('click', () => {
      adminState.tab = 'bulk';
      renderDashboardShell(document.getElementById('app'));
    });
  }

  function renderInventoryTab(el) {
    const U = getU();
    const cur = (adminState.settings && adminState.settings.currencySymbol) || '₹';
    const cats = adminState.categories.filter(c => !c.isSystemAll);
    const search = adminState.invSearch.trim().toLowerCase();
    const digitsSearch = U.extractDigits(search);

    const filtered = adminState.numbers.filter(n => {
      if (adminState.invStatusFilter === 'active' && n.isDeleted) return false;
      if (adminState.invStatusFilter === 'archived' && !n.isDeleted) return false;
      if (['Available', 'Reserved', 'Sold', 'Unavailable'].includes(adminState.invStatusFilter)) {
        if (n.isDeleted || n.status !== adminState.invStatusFilter) return false;
      }
      if (adminState.invCategoryFilter && n.categoryId !== adminState.invCategoryFilter) return false;
      if (search) {
        const match =
          (n.formattedNumber || '').toLowerCase().includes(search) ||
          (n.rawNumber || '').includes(digitsSearch || search) ||
          (n.id || '').toLowerCase().includes(search) ||
          (n.categoryName || '').toLowerCase().includes(search) ||
          (n.operatorName || '').toLowerCase().includes(search);
        if (!match) return false;
      }
      return true;
    });

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Number Inventory</h1>
          <p class="section-desc">Add, edit, mark sold, archive, or permanently remove VIP mobile numbers.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button class="btn btn-gold btn-sm" id="inv-add-btn">+ Add Number</button>
          <a href="/api/admin/export?includeArchived=true" class="btn btn-surface btn-sm">Export CSV</a>
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:18px;padding:14px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
          <div>
            <label class="field-label">Search Number / ID</label>
            <input id="inv-search-input" class="input-control" type="text" value="${U.escapeHtml(adminState.invSearch)}" placeholder="e.g. 98765 or NM-1001" />
          </div>
          <div>
            <label class="field-label">View / Status</label>
            <select id="inv-status-select" class="input-control">
              <option value="active" ${adminState.invStatusFilter === 'active' ? 'selected' : ''}>All Active (Non-Archived)</option>
              <option value="Available" ${adminState.invStatusFilter === 'Available' ? 'selected' : ''}>Available Only</option>
              <option value="Reserved" ${adminState.invStatusFilter === 'Reserved' ? 'selected' : ''}>Reserved</option>
              <option value="Sold" ${adminState.invStatusFilter === 'Sold' ? 'selected' : ''}>Sold</option>
              <option value="Unavailable" ${adminState.invStatusFilter === 'Unavailable' ? 'selected' : ''}>Unavailable</option>
              <option value="archived" ${adminState.invStatusFilter === 'archived' ? 'selected' : ''}>Archived (Soft-Deleted)</option>
              <option value="all" ${adminState.invStatusFilter === 'all' ? 'selected' : ''}>All incl. Archived</option>
            </select>
          </div>
          <div>
            <label class="field-label">Category</label>
            <select id="inv-cat-select" class="input-control">
              <option value="">All Categories</option>
              ${cats.map(c => `<option value="${U.escapeHtml(c.id)}" ${adminState.invCategoryFilter === c.id ? 'selected' : ''}>${U.escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>VIP Number</th>
              <th>Category</th>
              <th>Price</th>
              <th>Operator</th>
              <th>Status</th>
              <th>Featured</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="8" style="text-align:center;padding:28px;" class="muted">No matching numbers found.</td></tr>` : filtered.map(n => `
              <tr>
                <td class="muted">${U.escapeHtml(n.id)}</td>
                <td>
                  <div style="font-weight:700;font-size:15px;">${U.escapeHtml(n.formattedNumber)}</div>
                  <div class="muted" style="font-size:11.5px;">Raw: ${U.escapeHtml(n.rawNumber)}${n.isDeleted ? ' · ARCHIVED' : ''}</div>
                </td>
                <td>${U.escapeHtml(n.categoryName)}</td>
                <td class="gold-text" style="font-weight:700;">${U.formatPrice(n.price, cur)}</td>
                <td class="muted">${U.escapeHtml(n.operatorName || '—')}</td>
                <td>
                  ${n.isDeleted ? `<span class="status-badge status-unavailable">Archived</span>` : `
                    <select class="input-control" style="padding:5px 8px;font-size:12.5px;min-width:118px;" data-quick-status="${U.escapeHtml(n.id)}">
                      ${['Available', 'Reserved', 'Sold', 'Unavailable'].map(st => `<option value="${st}" ${n.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  `}
                </td>
                <td>${n.isFeatured ? '<span class="gold-text">Yes</span>' : '<span class="muted">No</span>'}</td>
                <td>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${!n.isDeleted ? `
                      <button class="btn btn-surface btn-xs" data-edit-num="${U.escapeHtml(n.id)}">Edit</button>
                      ${n.status !== 'Sold' ? `<button class="btn btn-outline btn-xs" data-mark-sold="${U.escapeHtml(n.id)}">Mark Sold</button>` : ''}
                      <button class="btn btn-danger btn-xs" data-archive-num="${U.escapeHtml(n.id)}">Archive</button>
                    ` : `
                      <button class="btn btn-outline btn-xs" data-restore-num="${U.escapeHtml(n.id)}">Restore</button>
                      <button class="btn btn-danger btn-xs" data-perm-del-num="${U.escapeHtml(n.id)}">Delete Permanently</button>
                    `}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('inv-add-btn').addEventListener('click', () => openNumberModal(null));
    document.getElementById('inv-search-input').addEventListener('input', (e) => {
      adminState.invSearch = e.target.value;
      renderInventoryTab(el);
      const inp = document.getElementById('inv-search-input');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    document.getElementById('inv-status-select').addEventListener('change', (e) => {
      adminState.invStatusFilter = e.target.value;
      renderInventoryTab(el);
    });
    document.getElementById('inv-cat-select').addEventListener('change', (e) => {
      adminState.invCategoryFilter = e.target.value;
      renderInventoryTab(el);
    });

    el.querySelectorAll('[data-edit-num]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = adminState.numbers.find(x => x.id === btn.getAttribute('data-edit-num'));
        if (item) openNumberModal(item);
      });
    });

    el.querySelectorAll('[data-quick-status]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-quick-status');
        try {
          await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id), {
            method: 'PUT',
            body: { status: sel.value }
          });
          U.showToast('Updated status to ' + sel.value + '.');
          await refreshAdmin();
        } catch (err) {
          U.showToast(err.message, true);
        }
      });
    });

    el.querySelectorAll('[data-mark-sold]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-mark-sold');
        try {
          await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id), {
            method: 'PUT',
            body: { status: 'Sold' }
          });
          U.showToast('Number marked as SOLD and removed from available listings.');
          await refreshAdmin();
        } catch (err) {
          U.showToast(err.message, true);
        }
      });
    });

    el.querySelectorAll('[data-archive-num]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-archive-num');
        const item = adminState.numbers.find(x => x.id === id);
        U.openModal(`
          <div class="modal-header">
            <h2 style="font-size:20px;">Archive VIP Number</h2>
            <button class="btn btn-surface btn-xs" onclick="window.NM.utils.closeModal()">Close</button>
          </div>
          <p class="muted" style="margin-top:0;">Archiving removes <strong>${U.escapeHtml(item ? item.formattedNumber : id)}</strong> from public listings while preserving historical records in Admin Archive.</p>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
            <button class="btn btn-surface btn-sm" onclick="window.NM.utils.closeModal()">Cancel</button>
            <button class="btn btn-danger btn-sm" id="confirm-archive-btn">Archive Number</button>
          </div>
        `);
        document.getElementById('confirm-archive-btn').addEventListener('click', async () => {
          try {
            await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id), { method: 'DELETE' });
            U.closeModal();
            U.showToast('Number archived.');
            await refreshAdmin();
          } catch (err) {
            U.showToast(err.message, true);
          }
        });
      });
    });

    el.querySelectorAll('[data-restore-num]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-restore-num');
        try {
          await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id) + '/restore', { method: 'POST' });
          U.showToast('Number restored from archive.');
          await refreshAdmin();
        } catch (err) {
          U.showToast(err.message, true);
        }
      });
    });

    el.querySelectorAll('[data-perm-del-num]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-perm-del-num');
        const item = adminState.numbers.find(x => x.id === id);
        U.openModal(`
          <div class="modal-header">
            <h2 style="font-size:20px;color:#FF8A86;">Permanent Deletion</h2>
            <button class="btn btn-surface btn-xs" onclick="window.NM.utils.closeModal()">Close</button>
          </div>
          <p class="muted" style="margin-top:0;">Type <strong>DELETE</strong> to permanently erase <strong>${U.escapeHtml(item ? item.formattedNumber : id)}</strong> (${U.escapeHtml(id)}) from database history. This cannot be undone.</p>
          <input id="perm-delete-confirm-input" class="input-control" type="text" placeholder="Type DELETE to confirm" />
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
            <button class="btn btn-surface btn-sm" onclick="window.NM.utils.closeModal()">Cancel</button>
            <button class="btn btn-danger btn-sm" id="confirm-perm-del-btn">Delete Permanently</button>
          </div>
        `);
        document.getElementById('confirm-perm-del-btn').addEventListener('click', async () => {
          const val = document.getElementById('perm-delete-confirm-input').value.trim();
          if (val !== 'DELETE') {
            U.showToast('Please type DELETE to confirm permanent removal.', true);
            return;
          }
          try {
            await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id) + '?permanent=true', { method: 'DELETE' });
            U.closeModal();
            U.showToast('Record permanently deleted.');
            await refreshAdmin();
          } catch (err) {
            U.showToast(err.message, true);
          }
        });
      });
    });
  }

  function openNumberModal(existing) {
    const U = getU();
    const cats = adminState.categories.filter(c => !c.isSystemAll);
    const isEdit = !!existing;
    const item = existing || {
      rawNumber: '',
      categoryId: cats[0] ? cats[0].id : '',
      price: '',
      description: '',
      status: 'Available',
      operatorName: '',
      isFeatured: false,
      collectionTag: ''
    };

    U.openModal(`
      <div class="modal-header">
        <h2 style="font-size:22px;">${isEdit ? 'Edit VIP Number (' + U.escapeHtml(item.id) + ')' : 'Add New VIP Number'}</h2>
        <button class="btn btn-surface btn-xs" onclick="window.NM.utils.closeModal()">Close</button>
      </div>
      <div id="num-modal-err" class="alert-banner error" style="display:none;margin-bottom:14px;"></div>
      <form id="num-modal-form" class="form-grid">
        <div class="form-row-2">
          <div>
            <label class="field-label">Mobile Number *</label>
            <input id="nm-mobile" class="input-control" type="text" required value="${U.escapeHtml(item.rawNumber)}" placeholder="e.g. 9876543210" />
            <div class="muted" style="font-size:11.5px;margin-top:4px;">Formatted Preview: <strong id="nm-preview" class="gold-text">${U.escapeHtml(U.formatVipNumber(item.rawNumber) || '—')}</strong></div>
          </div>
          <div>
            <label class="field-label">Category / Series *</label>
            <select id="nm-cat" class="input-control" required>
              ${cats.map(c => `<option value="${U.escapeHtml(c.id)}" ${item.categoryId === c.id ? 'selected' : ''}>${U.escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div>
            <label class="field-label">Price *</label>
            <input id="nm-price" class="input-control" type="number" min="0" step="1" required value="${U.escapeHtml(item.price)}" placeholder="e.g. 85000" />
          </div>
          <div>
            <label class="field-label">Availability Status *</label>
            <select id="nm-status" class="input-control">
              ${['Available', 'Reserved', 'Sold', 'Unavailable'].map(st => `<option value="${st}" ${item.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div>
            <label class="field-label">Operator (Optional)</label>
            <input id="nm-operator" class="input-control" type="text" value="${U.escapeHtml(item.operatorName || '')}" placeholder="e.g. Airtel, Jio, Vodafone Idea" />
          </div>
          <div>
            <label class="field-label">Special Collection Tag (Optional)</label>
            <input id="nm-collection" class="input-control" type="text" value="${U.escapeHtml(item.collectionTag || '')}" placeholder="e.g. Royal 0000 Suite" />
          </div>
        </div>
        <div>
          <label class="field-label">Description</label>
          <textarea id="nm-desc" class="input-control" placeholder="Highlight pattern rarity, symmetry, or business recall...">${U.escapeHtml(item.description || '')}</textarea>
        </div>
        <label style="display:flex;align-items:center;gap:9px;font-size:13.5px;cursor:pointer;">
          <input id="nm-featured" type="checkbox" ${item.isFeatured ? 'checked' : ''} />
          <span>Feature this number on the homepage</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
          <button type="button" class="btn btn-surface btn-sm" onclick="window.NM.utils.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">${isEdit ? 'Save Changes' : 'Save Listing'}</button>
        </div>
      </form>
    `);

    const mobInput = document.getElementById('nm-mobile');
    mobInput.addEventListener('input', () => {
      document.getElementById('nm-preview').textContent = U.formatVipNumber(mobInput.value) || '—';
    });

    document.getElementById('num-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('num-modal-err');
      errBox.style.display = 'none';
      const payload = {
        mobileNumber: document.getElementById('nm-mobile').value,
        categoryId: document.getElementById('nm-cat').value,
        price: Number(document.getElementById('nm-price').value),
        status: document.getElementById('nm-status').value,
        operatorName: document.getElementById('nm-operator').value,
        collectionTag: document.getElementById('nm-collection').value,
        description: document.getElementById('nm-desc').value,
        isFeatured: document.getElementById('nm-featured').checked
      };
      try {
        if (isEdit) {
          await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(item.id), { method: 'PUT', body: payload });
          U.showToast('Number listing updated.');
        } else {
          await U.apiFetch('/api/admin/numbers', { method: 'POST', body: payload });
          U.showToast('New VIP number added to vault.');
        }
        U.closeModal();
        await refreshAdmin();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      }
    });
  }

  function renderSoldTab(el) {
    const U = getU();
    const cur = (adminState.settings && adminState.settings.currencySymbol) || '₹';
    const sold = adminState.numbers.filter(n => !n.isDeleted && n.status === 'Sold');

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Sold Numbers History</h1>
          <p class="section-desc">Sold numbers are automatically removed from available listings and preserved here. Authorized admin can restore availability if needed.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>ID</th><th>VIP Number</th><th>Category</th><th>Sale Price</th><th>Sold Date</th><th>Update Status</th></tr></thead>
          <tbody>
            ${sold.length === 0 ? `<tr><td colspan="6" style="text-align:center;padding:28px;" class="muted">No sold numbers recorded yet.</td></tr>` : sold.map(n => `
              <tr>
                <td class="muted">${U.escapeHtml(n.id)}</td>
                <td><strong>${U.escapeHtml(n.formattedNumber)}</strong> <span class="status-badge status-sold" style="margin-left:6px;">SOLD</span></td>
                <td>${U.escapeHtml(n.categoryName)}</td>
                <td class="gold-text" style="font-weight:700;">${U.formatPrice(n.price, cur)}</td>
                <td class="muted">${U.formatDateTime(n.soldAt || n.updatedAt)}</td>
                <td>
                  <div style="display:flex;gap:8px;">
                    <button class="btn btn-outline btn-xs" data-relist="${U.escapeHtml(n.id)}">Mark Available</button>
                    <button class="btn btn-surface btn-xs" data-sold-edit="${U.escapeHtml(n.id)}">Edit</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-relist]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-relist');
        try {
          await U.apiFetch('/api/admin/numbers/' + encodeURIComponent(id), { method: 'PUT', body: { status: 'Available' } });
          U.showToast('Number status restored to Available.');
          await refreshAdmin();
        } catch (err) {
          U.showToast(err.message, true);
        }
      });
    });

    el.querySelectorAll('[data-sold-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = adminState.numbers.find(x => x.id === btn.getAttribute('data-sold-edit'));
        if (item) openNumberModal(item);
      });
    });
  }

  function renderCategoriesTab(el) {
    const U = getU();
    const cats = adminState.categories.slice().sort((a, b) => a.sortOrder - b.sortOrder);

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Category &amp; Series Management</h1>
          <p class="section-desc">Create unlimited number series, edit names, reorder storefront sequence, or deactivate categories.</p>
        </div>
        <button class="btn btn-gold btn-sm" id="cat-add-btn">+ Create New Category</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Order</th><th>Category Name</th><th>URL Slug</th><th>Available / Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${cats.map((c, idx) => `
              <tr>
                <td>
                  <div style="display:flex;align-items:center;gap:4px;">
                    <button class="btn btn-surface btn-xs" data-move-cat="${U.escapeHtml(c.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
                    <button class="btn btn-surface btn-xs" data-move-cat="${U.escapeHtml(c.id)}" data-dir="1" ${idx === cats.length - 1 ? 'disabled' : ''}>&darr;</button>
                  </div>
                </td>
                <td>
                  <strong>${U.escapeHtml(c.name)}</strong>
                  <div class="muted" style="font-size:12px;">${U.escapeHtml(c.description || '')}</div>
                </td>
                <td><a href="/series/${U.escapeHtml(c.slug)}" data-link="/series/${U.escapeHtml(c.slug)}" class="gold-text">/series/${U.escapeHtml(c.slug)}</a></td>
                <td>${c.availableCount} / ${c.totalCount}</td>
                <td>${c.isActive ? '<span class="status-badge status-available">Active</span>' : '<span class="status-badge status-unavailable">Inactive</span>'}</td>
                <td>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    <button class="btn btn-surface btn-xs" data-edit-cat="${U.escapeHtml(c.id)}">Edit</button>
                    ${!c.isSystemAll ? `
                      <button class="btn btn-outline btn-xs" data-toggle-cat="${U.escapeHtml(c.id)}">${c.isActive ? 'Deactivate' : 'Activate'}</button>
                      <button class="btn btn-danger btn-xs" data-del-cat="${U.escapeHtml(c.id)}">Delete</button>
                    ` : '<span class="muted" style="font-size:12px;">System Vault</span>'}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('cat-add-btn').addEventListener('click', () => openCategoryModal(null));

    el.querySelectorAll('[data-edit-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const c = cats.find(x => x.id === btn.getAttribute('data-edit-cat'));
        if (c) openCategoryModal(c);
      });
    });

    el.querySelectorAll('[data-toggle-cat]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = cats.find(x => x.id === btn.getAttribute('data-toggle-cat'));
        if (!c) return;
        try {
          await U.apiFetch('/api/admin/categories/' + encodeURIComponent(c.id), {
            method: 'PUT',
            body: { isActive: !c.isActive }
          });
          U.showToast((c.isActive ? 'Deactivated ' : 'Activated ') + c.name + '.');
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      });
    });

    el.querySelectorAll('[data-del-cat]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-cat');
        try {
          await U.apiFetch('/api/admin/categories/' + encodeURIComponent(id), { method: 'DELETE' });
          U.showToast('Category removed.');
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      });
    });

    el.querySelectorAll('[data-move-cat]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-move-cat');
        const dir = Number(btn.getAttribute('data-dir'));
        const list = cats.map(c => c.id);
        const i = list.indexOf(id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) return;
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
        try {
          await U.apiFetch('/api/admin/categories/reorder', { method: 'POST', body: { orderedIds: list } });
          U.showToast('Category order updated.');
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      });
    });
  }

  function openCategoryModal(existing) {
    const U = getU();
    const isEdit = !!existing;
    const cat = existing || { name: '', description: '' };
    U.openModal(`
      <div class="modal-header">
        <h2 style="font-size:21px;">${isEdit ? 'Edit Category' : 'Create New Category'}</h2>
        <button class="btn btn-surface btn-xs" onclick="window.NM.utils.closeModal()">Close</button>
      </div>
      <div id="cat-modal-err" class="alert-banner error" style="display:none;margin-bottom:14px;"></div>
      <form id="cat-modal-form" class="form-grid">
        <div>
          <label class="field-label">Category Name *</label>
          <input id="cat-name-in" class="input-control" type="text" required value="${U.escapeHtml(cat.name)}" placeholder="e.g. 7777 Series" />
        </div>
        <div>
          <label class="field-label">Description</label>
          <textarea id="cat-desc-in" class="input-control" placeholder="Describe what makes this series unique...">${U.escapeHtml(cat.description || '')}</textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-surface btn-sm" onclick="window.NM.utils.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">${isEdit ? 'Save Category' : 'Create Category'}</button>
        </div>
      </form>
    `);

    document.getElementById('cat-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('cat-modal-err');
      errBox.style.display = 'none';
      const payload = {
        name: document.getElementById('cat-name-in').value,
        description: document.getElementById('cat-desc-in').value
      };
      try {
        if (isEdit) {
          await U.apiFetch('/api/admin/categories/' + encodeURIComponent(cat.id), { method: 'PUT', body: payload });
          U.showToast('Category updated.');
        } else {
          await U.apiFetch('/api/admin/categories', { method: 'POST', body: payload });
          U.showToast('Category created.');
        }
        U.closeModal();
        await refreshAdmin();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      }
    });
  }

  function renderBulkTab(el) {
    const U = getU();
    const res = adminState.lastImportResult;
    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Bulk Inventory Management</h1>
          <p class="section-desc">Import VIP numbers from CSV or Excel (.xlsx), validate duplicates, review import errors, or export your full vault.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <a href="/api/admin/export-template" class="btn btn-outline btn-sm">Download CSV Template</a>
          <a href="/api/admin/export" class="btn btn-gold btn-sm">Export Inventory (CSV)</a>
        </div>
      </div>

      <div class="two-col-grid">
        <div class="panel-card">
          <h2 style="font-size:20px;margin-bottom:8px;">Upload CSV or Excel (.xlsx)</h2>
          <p class="muted" style="font-size:13.5px;margin-top:0;">Expected columns: <code>mobile_number, category, price, status, operator, featured, collection, description</code></p>
          <form id="bulk-file-form" class="form-grid">
            <div>
              <label class="field-label">Select .csv or .xlsx File</label>
              <input id="bulk-file-input" class="input-control" type="file" accept=".csv,.xlsx" required />
            </div>
            <button type="submit" class="btn btn-gold">Import File &amp; Validate</button>
          </form>
        </div>

        <div class="panel-card">
          <h2 style="font-size:20px;margin-bottom:8px;">Or Paste CSV Rows Directly</h2>
          <p class="muted" style="font-size:13.5px;margin-top:0;">Paste comma-separated lines with header row to quickly bulk-add numbers.</p>
          <form id="bulk-paste-form" class="form-grid">
            <textarea id="bulk-csv-text" class="input-control" style="min-height:120px;" placeholder="mobile_number,category,price,status,operator,featured,collection,description&#10;9822000011,0000 Series,55000,Available,Airtel,Yes,Royal 0000 Suite,Quadruple zero VIP ending"></textarea>
            <button type="submit" class="btn btn-outline">Import Pasted CSV</button>
          </form>
        </div>
      </div>

      ${res ? `
        <div class="panel-card" style="margin-top:22px;">
          <h2 style="font-size:20px;margin-bottom:12px;">Latest Import Report</h2>
          <div class="kpi-grid" style="margin-bottom:16px;">
            <div class="kpi-card"><div class="kpi-label">Total Rows</div><div class="kpi-value">${res.totalRows}</div></div>
            <div class="kpi-card"><div class="kpi-label">Imported</div><div class="kpi-value" style="color:#7EE078;">${res.importedCount}</div></div>
            <div class="kpi-card"><div class="kpi-label">Duplicates Skipped</div><div class="kpi-value" style="color:#F5C756;">${res.skippedCount}</div></div>
            <div class="kpi-card"><div class="kpi-label">Errors</div><div class="kpi-value" style="color:#FF8A86;">${res.errorCount}</div></div>
          </div>
          ${res.errors && res.errors.length > 0 ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Row #</th><th>Number</th><th>Validation Error</th></tr></thead>
                <tbody>
                  ${res.errors.map(e => `
                    <tr>
                      <td>${e.row}</td>
                      <td>${U.escapeHtml(e.number || '—')}</td>
                      <td style="color:#FF8A86;">${U.escapeHtml(e.message)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<div class="alert-banner">All rows imported cleanly with zero errors.</div>'}
        </div>
      ` : ''}
    `;

    document.getElementById('bulk-file-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('bulk-file-input');
      const file = fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result.split(',')[1];
          const resp = await U.apiFetch('/api/admin/import', {
            method: 'POST',
            body: { fileName: file.name, contentBase64: base64 }
          });
          adminState.lastImportResult = resp.result;
          U.showToast('Import complete: ' + resp.result.importedCount + ' added, ' + resp.result.errorCount + ' error(s).', resp.result.errorCount > 0 && resp.result.importedCount === 0);
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('bulk-paste-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const csvText = document.getElementById('bulk-csv-text').value;
      try {
        const resp = await U.apiFetch('/api/admin/import', {
          method: 'POST',
          body: { fileName: 'pasted.csv', csvText }
        });
        adminState.lastImportResult = resp.result;
        U.showToast('Import complete: ' + resp.result.importedCount + ' added.');
        await refreshAdmin();
      } catch (err) { U.showToast(err.message, true); }
    });
  }

  function renderOrdersTab(el) {
    const U = getU();
    const cur = (adminState.settings && adminState.settings.currencySymbol) || '₹';
    const orders = adminState.orders;

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Orders &amp; Reservations</h1>
          <p class="section-desc">Marking an order Completed automatically marks its numbers SOLD. Cancelling releases Reserved numbers back to Available.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Order ID</th><th>Customer</th><th>VIP Numbers</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${orders.length === 0 ? `<tr><td colspan="6" style="text-align:center;padding:28px;" class="muted">No orders placed yet.</td></tr>` : orders.map(o => `
              <tr>
                <td><strong>${U.escapeHtml(o.id)}</strong></td>
                <td>
                  <div><strong>${U.escapeHtml(o.customerName)}</strong></div>
                  <div class="muted" style="font-size:12px;">${U.escapeHtml(o.phone)}${o.city ? ' · ' + U.escapeHtml(o.city) : ''}</div>
                </td>
                <td>${(o.items || []).map(i => `<div>${U.escapeHtml(i.formattedNumber)} <span class="muted">(${U.formatPrice(i.price, cur)})</span></div>`).join('')}</td>
                <td class="gold-text" style="font-weight:700;">${U.formatPrice(o.totalAmount, cur)}</td>
                <td>
                  <select class="input-control" style="padding:6px 8px;font-size:12.5px;" data-order-status="${U.escapeHtml(o.id)}">
                    ${['Pending', 'Confirmed', 'Completed', 'Cancelled'].map(st => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                </td>
                <td class="muted">${U.formatDateTime(o.createdAt)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-order-status]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-order-status');
        try {
          await U.apiFetch('/api/admin/orders/' + encodeURIComponent(id), { method: 'PUT', body: { status: sel.value } });
          U.showToast('Order ' + id + ' updated to ' + sel.value + '.');
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      });
    });
  }

  function renderEnquiriesTab(el) {
    const U = getU();
    const enqs = adminState.enquiries;

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Customer Enquiries &amp; Leads</h1>
          <p class="section-desc">Track enquiries from the Contact form and individual VIP Number pages.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>ID</th><th>Customer</th><th>Number</th><th>Message / Source</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${enqs.length === 0 ? `<tr><td colspan="6" style="text-align:center;padding:28px;" class="muted">No enquiries yet.</td></tr>` : enqs.map(eq => `
              <tr>
                <td><strong>${U.escapeHtml(eq.id)}</strong></td>
                <td>
                  <div><strong>${U.escapeHtml(eq.customerName)}</strong></div>
                  <div class="muted" style="font-size:12px;">${U.escapeHtml(eq.phone)}${eq.email ? ' · ' + U.escapeHtml(eq.email) : ''}</div>
                </td>
                <td>${eq.formattedNumber ? `<strong class="gold-text">${U.escapeHtml(eq.formattedNumber)}</strong>` : '<span class="muted">General</span>'}</td>
                <td>
                  <div style="font-size:13px;">${U.escapeHtml(eq.message || '—')}</div>
                  <div class="muted" style="font-size:11.5px;">Source: ${U.escapeHtml(eq.source)}</div>
                </td>
                <td>
                  <select class="input-control" style="padding:6px 8px;font-size:12.5px;" data-enq-status="${U.escapeHtml(eq.id)}">
                    ${['New', 'Contacted', 'Converted', 'Closed'].map(st => `<option value="${st}" ${eq.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                </td>
                <td class="muted">${U.formatDateTime(eq.createdAt)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-enq-status]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-enq-status');
        try {
          await U.apiFetch('/api/admin/enquiries/' + encodeURIComponent(id), { method: 'PUT', body: { status: sel.value } });
          U.showToast('Enquiry updated.');
          await refreshAdmin();
        } catch (err) { U.showToast(err.message, true); }
      });
    });
  }

  function renderCustomersTab(el) {
    const U = getU();
    const cur = (adminState.settings && adminState.settings.currencySymbol) || '₹';
    const custs = adminState.customers;

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Customer Directory</h1>
          <p class="section-desc">Customers captured automatically from orders &amp; enquiries, plus manual CRM entries.</p>
        </div>
        <button class="btn btn-gold btn-sm" id="cust-add-btn">+ Add Customer</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>ID</th><th>Name</th><th>Contact</th><th>City</th><th>Orders / Enquiries</th><th>Total Spend</th><th>Actions</th></tr></thead>
          <tbody>
            ${custs.length === 0 ? `<tr><td colspan="7" style="text-align:center;padding:28px;" class="muted">No customers recorded yet.</td></tr>` : custs.map(c => `
              <tr>
                <td class="muted">${U.escapeHtml(c.id)}</td>
                <td><strong>${U.escapeHtml(c.name)}</strong></td>
                <td><div>${U.escapeHtml(c.phone)}</div><div class="muted" style="font-size:12px;">${U.escapeHtml(c.email || '')}</div></td>
                <td class="muted">${U.escapeHtml(c.city || '—')}</td>
                <td>${c.orderCount} orders · ${c.enquiryCount} enquiries</td>
                <td class="gold-text" style="font-weight:700;">${U.formatPrice(c.totalSpend || 0, cur)}</td>
                <td><button class="btn btn-surface btn-xs" data-edit-cust="${U.escapeHtml(c.id)}">Edit</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('cust-add-btn').addEventListener('click', () => openCustomerModal(null));
    el.querySelectorAll('[data-edit-cust]').forEach(btn => {
      btn.addEventListener('click', () => {
        const c = custs.find(x => x.id === btn.getAttribute('data-edit-cust'));
        if (c) openCustomerModal(c);
      });
    });
  }

  function openCustomerModal(existing) {
    const U = getU();
    const isEdit = !!existing;
    const c = existing || { name: '', phone: '', email: '', city: '', notes: '' };
    U.openModal(`
      <div class="modal-header">
        <h2 style="font-size:21px;">${isEdit ? 'Edit Customer' : 'Add Customer'}</h2>
        <button class="btn btn-surface btn-xs" onclick="window.NM.utils.closeModal()">Close</button>
      </div>
      <form id="cust-modal-form" class="form-grid">
        <div class="form-row-2">
          <div><label class="field-label">Full Name *</label><input id="cu-name" class="input-control" required value="${U.escapeHtml(c.name)}" /></div>
          <div><label class="field-label">Phone *</label><input id="cu-phone" class="input-control" required value="${U.escapeHtml(c.phone)}" /></div>
        </div>
        <div class="form-row-2">
          <div><label class="field-label">Email</label><input id="cu-email" class="input-control" type="email" value="${U.escapeHtml(c.email || '')}" /></div>
          <div><label class="field-label">City</label><input id="cu-city" class="input-control" value="${U.escapeHtml(c.city || '')}" /></div>
        </div>
        <div><label class="field-label">Notes</label><textarea id="cu-notes" class="input-control">${U.escapeHtml(c.notes || '')}</textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-surface btn-sm" onclick="window.NM.utils.closeModal()">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">Save Customer</button>
        </div>
      </form>
    `);

    document.getElementById('cust-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById('cu-name').value,
        phone: document.getElementById('cu-phone').value,
        email: document.getElementById('cu-email').value,
        city: document.getElementById('cu-city').value,
        notes: document.getElementById('cu-notes').value
      };
      try {
        if (isEdit) {
          await U.apiFetch('/api/admin/customers/' + encodeURIComponent(c.id), { method: 'PUT', body: payload });
        } else {
          await U.apiFetch('/api/admin/customers', { method: 'POST', body: payload });
        }
        U.closeModal();
        U.showToast('Customer saved.');
        await refreshAdmin();
      } catch (err) { U.showToast(err.message, true); }
    });
  }

  function renderSettingsTab(el) {
    const U = getU();
    const s = adminState.settings || {};

    el.innerHTML = `
      <div class="section-header" style="margin-bottom:20px;">
        <div>
          <h1 class="section-title">Concierge &amp; Security Settings</h1>
          <p class="section-desc">Update direct WhatsApp/Call numbers, business info, and owner login credentials without touching code.</p>
        </div>
      </div>

      <form id="settings-form" class="two-col-grid">
        <div class="panel-card form-grid">
          <h2 style="font-size:20px;">Business Contact &amp; Storefront</h2>
          <div><label class="field-label">Business Name</label><input id="st-bname" class="input-control" value="${U.escapeHtml(s.businessName || '')}" /></div>
          <div><label class="field-label">Tagline</label><input id="st-tag" class="input-control" value="${U.escapeHtml(s.tagline || '')}" /></div>
          <div class="form-row-2">
            <div><label class="field-label">WhatsApp Number (with country code)</label><input id="st-wa" class="input-control" value="${U.escapeHtml(s.whatsappNumber || '')}" /></div>
            <div><label class="field-label">Call Now Phone Number</label><input id="st-phone" class="input-control" value="${U.escapeHtml(s.phoneNumber || '')}" /></div>
          </div>
          <div class="form-row-2">
            <div><label class="field-label">Concierge Email</label><input id="st-email" class="input-control" value="${U.escapeHtml(s.email || '')}" /></div>
            <div><label class="field-label">Currency Symbol</label><input id="st-cur" class="input-control" value="${U.escapeHtml(s.currencySymbol || '₹')}" /></div>
          </div>
          <div><label class="field-label">Office Address</label><input id="st-addr" class="input-control" value="${U.escapeHtml(s.address || '')}" /></div>
          <div><label class="field-label">Support Hours</label><input id="st-hrs" class="input-control" value="${U.escapeHtml(s.supportHours || '')}" /></div>
        </div>

        <div class="panel-card form-grid" style="align-content:start;">
          <h2 style="font-size:20px;">Change Admin Password</h2>
          <p class="muted" style="font-size:13px;margin:0;">Leave blank to keep your current password unchanged.</p>
          <div><label class="field-label">Current Password</label><input id="st-cur-pass" class="input-control" type="password" autocomplete="current-password" /></div>
          <div><label class="field-label">New Password (min 8 chars)</label><input id="st-new-pass" class="input-control" type="password" autocomplete="new-password" /></div>
          <button type="submit" class="btn btn-gold" style="margin-top:8px;">Save All Settings</button>
        </div>
      </form>
    `;

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await U.apiFetch('/api/admin/settings', {
          method: 'PUT',
          body: {
            businessName: document.getElementById('st-bname').value,
            tagline: document.getElementById('st-tag').value,
            whatsappNumber: document.getElementById('st-wa').value,
            phoneNumber: document.getElementById('st-phone').value,
            email: document.getElementById('st-email').value,
            currencySymbol: document.getElementById('st-cur').value,
            address: document.getElementById('st-addr').value,
            supportHours: document.getElementById('st-hrs').value,
            currentPassword: document.getElementById('st-cur-pass').value,
            newPassword: document.getElementById('st-new-pass').value
          }
        });
        adminState.settings = res.settings;
        if (window.NM.state) window.NM.state.settings = res.settings;
        U.showToast('Settings saved.');
        await refreshAdmin();
      } catch (err) {
        U.showToast(err.message, true);
      }
    });
  }

  async function refreshAdmin() {
    await loadAdminData();
    if (window.NM.refreshBootstrap) await window.NM.refreshBootstrap();
    renderDashboardShell(document.getElementById('app'));
  }

  window.NM.renderAdminRoute = renderAdminRoute;
})();

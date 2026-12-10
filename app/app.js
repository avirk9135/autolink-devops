/* ============================================================
   AutoLink – Frontend Logic
   All data now fetched from PHP/MySQL backend via fetch()
   ============================================================ */

// ── API helpers ───────────────────────────────────────────────

const API = {
    auth:     'api/auth.php',
    cars:     'api/cars.php',
    bookings: 'api/bookings.php',
};

async function apiFetch(url, options = {}) {
    try {
        const res = await fetch(url, {
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
            ...options,
        });
        return await res.json();
    } catch (err) {
        console.error('API error:', err);
        return { success: false, error: 'Network error. Is the server running?' };
    }
}

// ── Session / Auth state ──────────────────────────────────────

let currentUser = null;

async function loadUser() {
    const data = await apiFetch(`${API.auth}?action=check`);
    currentUser = data.loggedIn ? data.user : null;
    updateNav();
}

function updateNav() {
    const loginBtn  = document.querySelector('.btn-login');
    const signupBtn = document.querySelector('.btn-signup');
    const logoutEl  = document.getElementById('nav-logout');
    const userLabel = document.getElementById('nav-user-label');

    if (currentUser) {
        if (loginBtn)  loginBtn.style.display  = 'none';
        if (signupBtn) signupBtn.style.display = 'none';
        if (logoutEl)  logoutEl.style.display  = 'inline-flex';
        if (userLabel) userLabel.textContent    = `Hi, ${currentUser.name.split(' ')[0]}`;
    } else {
        if (loginBtn)  loginBtn.style.display  = '';
        if (signupBtn) signupBtn.style.display = '';
        if (logoutEl)  logoutEl.style.display  = 'none';
        if (userLabel) userLabel.textContent    = '';
    }
}

async function logout() {
    await apiFetch(`${API.auth}?action=logout`, { method: 'POST' });
    currentUser = null;
    window.location.href = 'index.html';
}

// ── Theme toggle ──────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    // Restore saved theme
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-mode');
    }

    const themeBtn = document.querySelector('.btn-ghost[title="Toggle theme"]');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            document.body.classList.toggle('light-mode');
            localStorage.setItem('theme', document.body.classList.contains('light-mode') ? 'light' : 'dark');
        });
    }

    loadUser().then(() => {
        // Page-specific initialisation
        if (document.getElementById('cars-grid'))          initHomePage();
        if (document.getElementById('dealer-fleet-grid'))  initDealerDashboard();
    });
});

// ── Role tab (signup page) ────────────────────────────────────

function selectRole(role) {
    const customerTab = document.getElementById('tab-customer');
    const dealerTab   = document.getElementById('tab-dealer');
    const extraFields = document.getElementById('dealer-fields');

    if (customerTab) customerTab.classList.toggle('active', role === 'customer');
    if (dealerTab)   dealerTab.classList.toggle('active', role === 'dealer');
    if (extraFields) extraFields.style.display = role === 'dealer' ? 'block' : 'none';
}

// ── Form validation helpers ───────────────────────────────────

function showError(inputId, message) {
    const input     = document.getElementById(inputId);
    const inputWrap = input.closest('.form-input-wrap');
    inputWrap.classList.add('error');

    let errorEl = inputWrap.nextElementSibling;
    if (!errorEl || !errorEl.classList.contains('error-text')) {
        errorEl = document.createElement('div');
        errorEl.className = 'error-text';
        inputWrap.parentNode.insertBefore(errorEl, inputWrap.nextSibling);
    }
    errorEl.textContent  = message;
    errorEl.style.display = 'block';
}

function clearErrors(formId) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.querySelectorAll('.form-input-wrap.error').forEach(w => w.classList.remove('error'));
    form.querySelectorAll('.error-text').forEach(t => t.style.display = 'none');
}

function showFormMessage(formId, message, isError = false) {
    let el = document.getElementById(formId + '-msg');
    if (!el) {
        el = document.createElement('p');
        el.id = formId + '-msg';
        el.style.cssText = 'margin-top:1rem;padding:.75rem;border-radius:.5rem;font-size:.9rem;text-align:center;';
        document.getElementById(formId)?.appendChild(el);
    }
    el.style.background = isError ? 'rgba(239,68,68,.15)' : 'rgba(59,130,246,.15)';
    el.style.color      = isError ? '#ef4444' : '#60a5fa';
    el.textContent      = message;
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ── Login ─────────────────────────────────────────────────────

async function handleLogin(event) {
    event.preventDefault();
    clearErrors('login-form');

    const email = document.getElementById('login-email').value.trim();
    const pass  = document.getElementById('login-pass').value.trim();

    let valid = true;
    if (!email)                { showError('login-email', 'Email is required.');          valid = false; }
    else if (!isValidEmail(email)) { showError('login-email', 'Enter a valid email.');    valid = false; }
    if (!pass)                 { showError('login-pass',  'Password is required.');       valid = false; }
    if (!valid) return;

    const btn = document.querySelector('#login-form .btn-submit');
    btn.disabled    = true;
    btn.textContent = 'Signing in…';

    const data = await apiFetch(`${API.auth}?action=login`, {
        method: 'POST',
        body:   JSON.stringify({ email, password: pass }),
    });

    btn.disabled    = false;
    btn.innerHTML   = 'Sign In <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';

    if (data.success) {
        currentUser = data.user;
        window.location.href = data.user.role === 'dealer' ? 'dealer-dashboard.html' : 'index.html';
    } else {
        showFormMessage('login-form', data.error || 'Login failed.', true);
    }
}

// ── Signup ────────────────────────────────────────────────────

async function handleSignup(event) {
    event.preventDefault();
    clearErrors('signup-form');

    const name  = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const pass  = document.getElementById('signup-pass').value.trim();
    const role  = document.getElementById('tab-dealer').classList.contains('active') ? 'dealer' : 'customer';

    let valid = true;
    if (!name)                      { showError('signup-name',  'Full name is required.');                   valid = false; }
    if (!email)                     { showError('signup-email', 'Email is required.');                        valid = false; }
    else if (!isValidEmail(email))  { showError('signup-email', 'Enter a valid email.');                      valid = false; }
    if (!pass)                      { showError('signup-pass',  'Password is required.');                     valid = false; }
    else if (pass.length < 6)       { showError('signup-pass',  'Password must be at least 6 characters.');  valid = false; }

    let dealer_address = null, dealer_iban = null;
    if (role === 'dealer') {
        dealer_address = document.getElementById('dealer-address').value.trim();
        dealer_iban    = document.getElementById('dealer-iban').value.trim();
        if (!dealer_address) { showError('dealer-address', 'Dealership address is required.'); valid = false; }
        if (!dealer_iban)    { showError('dealer-iban',    'IBAN is required.');               valid = false; }
    }

    if (!valid) return;

    const btn = document.querySelector('#signup-form .btn-submit');
    btn.disabled    = true;
    btn.textContent = 'Creating account…';

    const data = await apiFetch(`${API.auth}?action=signup`, {
        method: 'POST',
        body:   JSON.stringify({ name, email, password: pass, role, dealer_address, dealer_iban }),
    });

    btn.disabled  = false;
    btn.innerHTML = 'Get Started <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';

    if (data.success) {
        currentUser = data.user;
        window.location.href = data.user.role === 'dealer' ? 'dealer-dashboard.html' : 'index.html';
    } else {
        showFormMessage('signup-form', data.error || 'Signup failed.', true);
    }
}

// ── HOME PAGE — browse / search cars ─────────────────────────

function initHomePage() {
    loadCars();  // load all active cars on page open
}

async function loadCars(filters = {}) {
    const grid  = document.getElementById('cars-grid');
    const count = document.getElementById('car-count');
    if (!grid) return;

    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--muted)">Loading cars…</div>';

    const params = new URLSearchParams(filters).toString();
    const data   = await apiFetch(`${API.cars}${params ? '?' + params : ''}`);

    if (!data.success) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><h3>Error</h3><p>${data.error}</p></div>`;
        return;
    }

    const cars = data.cars;
    count.textContent = `${cars.length} car${cars.length !== 1 ? 's' : ''} available`;

    if (cars.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            <svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99z"/></svg>
            <h3>No cars found</h3><p>Try adjusting your search filters.</p>
          </div>`;
        return;
    }

    grid.innerHTML = cars.map(c => `
      <div class="car-card" onclick="openModal(${c.id}, '${esc(c.name)}', '${esc(c.category)} · ${c.year} · ${c.transmission}', ${c.price_per_day})">
        <div class="car-img">
          <svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99z"/></svg>
        </div>
        <div class="car-info">
          <div class="car-name">${esc(c.name)}</div>
          <div class="car-meta">${esc(c.category)} · ${c.year} · ${c.transmission}</div>
          <div class="car-meta" style="font-size:.8rem">📍 ${esc(c.location)}</div>
          <div class="car-price">$${Number(c.price_per_day).toLocaleString()} <span>/ day</span></div>
        </div>
      </div>`).join('');
}

function searchCars() {
    const filters = {};
    const loc   = document.getElementById('s-location')?.value.trim();
    const model = document.getElementById('s-model')?.value.trim();
    const price = document.getElementById('s-price')?.value.trim();

    if (loc)   filters.location  = loc;
    if (model) filters.model     = model;
    if (price) filters.max_price = price;

    loadCars(filters);
    document.querySelector('.vehicles-section')?.scrollIntoView({ behavior: 'smooth' });
}

// ── BOOKING MODAL ─────────────────────────────────────────────

let currentCarId    = 0;
let currentCarPrice = 0;

function openModal(id, name, meta, price) {
    currentCarId    = id;
    currentCarPrice = price;

    document.getElementById('modal-car-name').innerText  = name;
    document.getElementById('modal-car-meta').innerText  = meta;
    document.getElementById('modal-car-price').innerText = '$' + Number(price).toLocaleString();
    document.getElementById('pickup-date').value  = '';
    document.getElementById('rental-days').value  = 1;

    const msgEl = document.getElementById('booking-msg');
    if (msgEl) msgEl.textContent = '';

    updateTotalCost();
    document.getElementById('booking-modal').classList.add('active');
}

function closeModal() {
    document.getElementById('booking-modal').classList.remove('active');
}

function updateTotalCost() {
    const days  = parseInt(document.getElementById('rental-days')?.value) || 1;
    const total = currentCarPrice * days;
    document.getElementById('modal-total-cost').innerText = '$' + total.toLocaleString();
}

async function confirmBooking() {
    if (!currentUser) {
        alert('Please log in to make a booking.');
        window.location.href = 'login.html';
        return;
    }
    if (currentUser.role !== 'customer') {
        alert('Only customers can make bookings. Please log in as a customer.');
        return;
    }

    const date = document.getElementById('pickup-date').value;
    const days = parseInt(document.getElementById('rental-days').value) || 1;

    if (!date) { alert('Please select a pickup date.'); return; }

    const confirmBtn = document.querySelector('.btn-confirm');
    confirmBtn.disabled    = true;
    confirmBtn.textContent = 'Booking…';

    const data = await apiFetch(API.bookings, {
        method: 'POST',
        body:   JSON.stringify({ car_id: currentCarId, pickup_date: date, rental_days: days }),
    });

    confirmBtn.disabled    = false;
    confirmBtn.textContent = 'Confirm Booking';

    if (data.success) {
        alert(`✅ Booking confirmed!\nTotal cost: $${Number(data.total_cost).toLocaleString()}\nWe will contact you shortly.`);
        closeModal();
        loadCars();   // refresh grid (car now shows as rented)
    } else {
        let msgEl = document.getElementById('booking-msg');
        if (!msgEl) {
            msgEl = document.createElement('p');
            msgEl.id = 'booking-msg';
            msgEl.style.cssText = 'color:#ef4444;margin:.5rem 0;font-size:.9rem;';
            document.querySelector('.modal-actions')?.before(msgEl);
        }
        msgEl.textContent = data.error || 'Booking failed.';
    }
}

// ── DEALER DASHBOARD ──────────────────────────────────────────

async function initDealerDashboard() {
    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }
    if (currentUser.role !== 'dealer') {
        alert('Dealer access only.');
        window.location.href = 'index.html';
        return;
    }

    const welcomeEl = document.querySelector('.dashboard-header h1');
    if (welcomeEl) {
        welcomeEl.innerHTML = `Welcome back, <span style="color:var(--blue);">${esc(currentUser.name)}</span>`;
    }

    await loadDealerFleet();
    await loadDealerStats();
}

async function loadDealerFleet() {
    const grid = document.getElementById('dealer-fleet-grid');
    if (!grid) return;

    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--muted)">Loading your fleet…</div>';

    const data = await apiFetch(`${API.cars}?dealer=1`);
    if (!data.success) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><h3>Error</h3><p>${data.error}</p></div>`;
        return;
    }

    const cars = data.cars;
    if (cars.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            <h3>No vehicles listed yet</h3>
            <p>Click "Add Vehicle" to list your first car.</p>
          </div>`;
        return;
    }

    grid.innerHTML = cars.map(c => {
        const badgeClass = c.status === 'active' ? 'status-active' : 'status-rented';
        return `
          <div class="car-card" id="car-card-${c.id}">
            <div class="car-img" style="height:140px;">
              <svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99z"/></svg>
            </div>
            <div class="car-info">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.3rem;">
                <div class="car-name" style="margin-bottom:0;cursor:default;">${esc(c.name)}</div>
                <span class="status-badge ${badgeClass}">${c.status === 'active' ? 'Active' : 'Rented'}</span>
              </div>
              <div class="car-meta">${esc(c.category)} · ${c.year} · ${c.transmission}</div>
              <div class="car-meta" style="font-size:.8rem;">📍 ${esc(c.location)}</div>
              <div class="car-price">$${Number(c.price_per_day).toLocaleString()} <span>/ day</span></div>
              <div class="card-actions">
                <button class="btn-edit"   onclick="openEditModal(${c.id}, '${esc(c.name)}', '${esc(c.category)}', ${c.year}, '${c.transmission}', '${esc(c.location)}', ${c.price_per_day})">Edit</button>
                <button class="btn-delete" onclick="deleteCar(${c.id}, '${esc(c.name)}')">Delete</button>
              </div>
            </div>
          </div>`;
    }).join('');
}

async function loadDealerStats() {
    const data = await apiFetch(`${API.cars}?dealer=1`);
    if (!data.success) return;

    const cars        = data.cars;
    const totalCars   = cars.length;
    const rentedCars  = cars.filter(c => c.status === 'rented').length;

    // Bookings for earnings
    const bData = await apiFetch(`${API.bookings}?dealer=1`);
    let earnings = 0;
    if (bData.success) {
        const thisMonth = new Date().getMonth();
        const thisYear  = new Date().getFullYear();
        earnings = bData.bookings
            .filter(b => {
                const d = new Date(b.created_at);
                return d.getMonth() === thisMonth && d.getFullYear() === thisYear && b.status !== 'cancelled';
            })
            .reduce((sum, b) => sum + parseFloat(b.total_cost), 0);
    }

    // Update stat cards
    const vals = document.querySelectorAll('.stat-val');
    if (vals[0]) vals[0].textContent = totalCars;
    if (vals[1]) vals[1].textContent = rentedCars;
    if (vals[2]) vals[2].textContent = '$' + earnings.toLocaleString();
}

// ── ADD VEHICLE MODAL ─────────────────────────────────────────

function openAddModal() {
    document.getElementById('add-car-modal').classList.add('active');
    document.getElementById('add-car-form').reset();
    const msgEl = document.getElementById('add-car-msg');
    if (msgEl) msgEl.textContent = '';
}

function closeAddModal() {
    document.getElementById('add-car-modal').classList.remove('active');
}

async function submitAddCar(event) {
    event.preventDefault();
    const msgEl = document.getElementById('add-car-msg');
    if (msgEl) msgEl.textContent = '';

    const payload = {
        name:         document.getElementById('ac-name').value.trim(),
        category:     document.getElementById('ac-category').value.trim(),
        year:         parseInt(document.getElementById('ac-year').value),
        transmission: document.getElementById('ac-transmission').value,
        location:     document.getElementById('ac-location').value.trim(),
        price_per_day: parseFloat(document.getElementById('ac-price').value),
    };

    const btn = document.querySelector('#add-car-form .btn-submit');
    btn.disabled    = true;
    btn.textContent = 'Adding…';

    const data = await apiFetch(API.cars, { method: 'POST', body: JSON.stringify(payload) });

    btn.disabled    = false;
    btn.textContent = 'Add Vehicle';

    if (data.success) {
        closeAddModal();
        await loadDealerFleet();
        await loadDealerStats();
    } else {
        if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = data.error || 'Failed to add car.'; }
    }
}

// ── EDIT VEHICLE MODAL ────────────────────────────────────────

let editCarId = 0;

function openEditModal(id, name, category, year, transmission, location, price) {
    editCarId = id;
    document.getElementById('ec-name').value         = name;
    document.getElementById('ec-category').value     = category;
    document.getElementById('ec-year').value         = year;
    document.getElementById('ec-transmission').value = transmission;
    document.getElementById('ec-location').value     = location;
    document.getElementById('ec-price').value        = price;
    const msgEl = document.getElementById('edit-car-msg');
    if (msgEl) msgEl.textContent = '';
    document.getElementById('edit-car-modal').classList.add('active');
}

function closeEditModal() {
    document.getElementById('edit-car-modal').classList.remove('active');
}

async function submitEditCar(event) {
    event.preventDefault();
    const msgEl = document.getElementById('edit-car-msg');
    if (msgEl) msgEl.textContent = '';

    const payload = {
        name:          document.getElementById('ec-name').value.trim(),
        category:      document.getElementById('ec-category').value.trim(),
        year:          parseInt(document.getElementById('ec-year').value),
        transmission:  document.getElementById('ec-transmission').value,
        location:      document.getElementById('ec-location').value.trim(),
        price_per_day: parseFloat(document.getElementById('ec-price').value),
    };

    const btn = document.querySelector('#edit-car-form .btn-submit');
    btn.disabled    = true;
    btn.textContent = 'Saving…';

    const data = await apiFetch(`${API.cars}?id=${editCarId}`, { method: 'PUT', body: JSON.stringify(payload) });

    btn.disabled    = false;
    btn.textContent = 'Save Changes';

    if (data.success) {
        closeEditModal();
        await loadDealerFleet();
    } else {
        if (msgEl) { msgEl.style.color = '#ef4444'; msgEl.textContent = data.error || 'Update failed.'; }
    }
}

async function deleteCar(id, name) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;

    const data = await apiFetch(`${API.cars}?id=${id}`, { method: 'DELETE' });

    if (data.success) {
        await loadDealerFleet();
        await loadDealerStats();
    } else {
        alert(data.error || 'Delete failed.');
    }
}

// ── Utility ───────────────────────────────────────────────────

function esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// Temporary: deliberate lint error to test the failure email.
if (undefinedVariable == 1) { undefinedFunction(); }

const state = {
  token: localStorage.getItem('bw_hms_token') || '',
  user: null,
  lang: localStorage.getItem('bw_hms_lang') || 'id',
  activeModule: 'dashboard',
  searchQuery: '',
  sortKey: '',
  sortAsc: true,
  page: 1,
  pageSize: 6,
  notifications: []
};

const NAV_ITEMS = [
  { id: 'dashboard', icon: '📊', i18n: 'nav_dashboard' },
  { id: 'patients', icon: '🧑‍⚕️', i18n: 'nav_patients' },
  { id: 'doctors', icon: '🩺', i18n: 'nav_doctors' },
  { id: 'registrations', icon: '📝', i18n: 'nav_registrations' },
  { id: 'queues', icon: '🔔', i18n: 'nav_queues' },
  { id: 'medical_records', icon: '📋', i18n: 'nav_medical_records' },
  { id: 'inpatient', icon: '🛏️', i18n: 'nav_inpatient' },
  { id: 'pharmacy', icon: '💊', i18n: 'nav_pharmacy' },
  { id: 'laboratory', icon: '🔬', i18n: 'nav_laboratory' },
  { id: 'billing', icon: '💳', i18n: 'nav_billing' },
  { id: 'reports', icon: '📑', i18n: 'nav_reports' },
  { id: 'settings', icon: '⚙️', i18n: 'nav_settings' }
];

function t(key) {
  return (window.HMS_I18N[state.lang] && window.HMS_I18N[state.lang][key]) || key;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rp(val) {
  return 'Rp ' + Number(val || 0).toLocaleString('id-ID');
}

function showLoader(on) {
  document.getElementById('global-loader').classList.toggle('hidden', !on);
}

function toast(msg, isError = false) {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

async function api(path, opts = {}) {
  showLoader(true);
  try {
    const headers = { ...(opts.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (opts.body && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const res = await fetch(path, { ...opts, headers });
    const contentType = res.headers.get('Content-Type') || '';
    if (!contentType.includes('application/json')) {
      if (!res.ok) throw new Error('Permintaan gagal');
      return res;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Terjadi kesalahan');
    return data;
  } finally {
    showLoader(false);
  }
}

function setLanguage(lang) {
  state.lang = lang;
  localStorage.setItem('bw_hms_lang', lang);
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  if (state.user) {
    renderSidebar();
    loadModule(state.activeModule);
  }
}

function toggleMobileSidebar(open) {
  document.getElementById('sidebar').classList.toggle('open', open);
  document.getElementById('sidebar-backdrop').classList.toggle('hidden', !open);
}

function togglePasswordVisibility() {
  const inp = document.getElementById('login-password');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function fillDemoRole(username) {
  document.getElementById('login-identifier').value = username;
  document.getElementById('login-password').value = 'bhumiwaras123';
}

function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-overlay').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

function confirmDialog(message, onConfirm) {
  openModal('Konfirmasi Tindakan', `
    <p style="font-size:13.5px; margin-bottom:16px;">${esc(message)}</p>
    <div class="modal-actions">
      <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
      <button type="button" class="btn-primary" id="confirm-yes-btn">Ya, Lanjutkan</button>
    </div>
  `);
  document.getElementById('confirm-yes-btn').onclick = async () => {
    closeModal();
    await onConfirm();
  };
}

function printHtmlDoc(html) {
  const area = document.getElementById('print-area');
  area.innerHTML = html;
  window.print();
}

// === AUTH FLOWS ===
async function handleLoginSubmit(e) {
  e.preventDefault();
  const identifier = document.getElementById('login-identifier').value.trim();
  const password = document.getElementById('login-password').value;
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    });
    if (res.requires2FA) {
      open2FAModal(res.challengeId, res.devOtpPreview);
      return;
    }
    completeSignIn(res);
  } catch (err) {
    toast(err.message, true);
  }
}

function open2FAModal(challengeId, previewOtp) {
  openModal('Verifikasi Dua Faktor (2FA)', `
    <div class="alert-info alert-strip">Kode OTP 6 digit aktif. (Preview demo: <strong>${esc(previewOtp)}</strong>)</div>
    <form id="twofa-form">
      <div class="form-group">
        <label>Masukkan Kode OTP</label>
        <input id="twofa-code" type="text" maxlength="6" value="${esc(previewOtp)}" required />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn-primary">Verifikasi &amp; Masuk</button>
      </div>
    </form>
  `);
  document.getElementById('twofa-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/auth/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ challengeId, code: document.getElementById('twofa-code').value })
      });
      closeModal();
      completeSignIn(res);
    } catch (err) {
      toast(err.message, true);
    }
  };
}

function openForgotPasswordModal(e) {
  e.preventDefault();
  openModal('Reset Kata Sandi (Lupa Password)', `
    <form id="forgot-form">
      <div class="form-group">
        <label>Username atau Email Terdaftar</label>
        <input id="fp-ident" type="text" placeholder="contoh: dokter" required />
      </div>
      <div class="form-group">
        <label>Kata Sandi Baru (minimal 6 karakter)</label>
        <input id="fp-pass" type="password" minlength="6" required />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Tutup</button>
        <button type="submit" class="btn-primary">Simpan Kata Sandi Baru</button>
      </div>
    </form>
  `);
  document.getElementById('forgot-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: document.getElementById('fp-ident').value,
          newPassword: document.getElementById('fp-pass').value
        })
      });
      toast(res.message);
      closeModal();
    } catch (err) {
      toast(err.message, true);
    }
  };
}

function completeSignIn(res) {
  state.token = res.token;
  state.user = res.user;
  localStorage.setItem('bw_hms_token', res.token);
  enterAuthenticatedShell();
  toast(`Selamat datang, ${res.user.fullName} (${res.user.roleName})`);
}

async function handleLogout() {
  try {
    if (state.token) await api('/api/auth/logout', { method: 'POST' });
  } catch (_e) { /* ignore expired */ }
  state.token = '';
  state.user = null;
  localStorage.removeItem('bw_hms_token');
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('login-view').classList.remove('hidden');
}

function enterAuthenticatedShell() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  document.getElementById('user-fullname').textContent = state.user.fullName;
  document.getElementById('user-rolename').textContent = state.user.roleName;
  const initials = state.user.fullName.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  document.getElementById('user-avatar').textContent = initials || 'BW';
  renderSidebar();
  const firstMod = state.user.allowedModules[0] || 'dashboard';
  loadModule(firstMod);
}

function renderSidebar() {
  const allowed = state.user.allowedModules || ['dashboard'];
  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = NAV_ITEMS.filter((it) => allowed.includes(it.id)).map((it) => `
    <button type="button" class="nav-item ${state.activeModule === it.id ? 'active' : ''}" onclick="loadModule('${it.id}')">
      <span>${it.icon}</span>
      <span>${esc(t(it.i18n))}</span>
    </button>
  `).join('');
}

function toggleNotifPopover() {
  document.getElementById('notif-popover').classList.toggle('hidden');
}

function onGlobalSearch(val) {
  state.searchQuery = val.toLowerCase();
  state.page = 1;
  loadModule(state.activeModule);
}

function hasRole(...roles) {
  return state.user && roles.includes(state.user.role);
}

function filterSortPaginate(rows, searchableKeys) {
  let list = rows;
  if (state.searchQuery) {
    list = list.filter((r) => searchableKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(state.searchQuery)));
  }
  if (state.sortKey) {
    list = [...list].sort((a, b) => {
      const av = String(a[state.sortKey] ?? '');
      const bv = String(b[state.sortKey] ?? '');
      return state.sortAsc ? av.localeCompare(bv, undefined, { numeric: true }) : bv.localeCompare(av, undefined, { numeric: true });
    });
  }
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  const slice = list.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);
  return { slice, total, totalPages };
}

function sortBy(key) {
  if (state.sortKey === key) state.sortAsc = !state.sortAsc;
  else { state.sortKey = key; state.sortAsc = true; }
  loadModule(state.activeModule);
}

function gotoPage(p) {
  state.page = p;
  loadModule(state.activeModule);
}

function paginationBarHtml(total, totalPages) {
  if (total === 0) return '';
  return `<div class="pagination-bar">
    <span>Menampilkan halaman ${state.page} dari ${totalPages} (${total} data)</span>
    <div style="display:flex; gap:6px;">
      <button class="btn-outline-sm" ${state.page <= 1 ? 'disabled' : ''} onclick="gotoPage(${state.page - 1})">Prev</button>
      <button class="btn-outline-sm" ${state.page >= totalPages ? 'disabled' : ''} onclick="gotoPage(${state.page + 1})">Next</button>
    </div>
  </div>`;
}

async function loadModule(modId) {
  if (state.activeModule !== modId) {
    state.activeModule = modId;
    state.page = 1;
    state.sortKey = '';
  }
  renderSidebar();
  toggleMobileSidebar(false);
  const el = document.getElementById('page-content');

  try {
    if (modId === 'dashboard') await renderDashboard(el);
    else if (modId === 'patients') await renderPatients(el);
    else if (modId === 'doctors') await renderDoctors(el);
    else if (modId === 'registrations') await renderRegistrations(el);
    else if (modId === 'queues') await renderQueues(el);
    else if (modId === 'medical_records') await renderMedicalRecords(el);
    else if (modId === 'inpatient') await renderInpatient(el);
    else if (modId === 'pharmacy') await renderPharmacy(el);
    else if (modId === 'laboratory') await renderLaboratory(el);
    else if (modId === 'billing') await renderBilling(el);
    else if (modId === 'reports') await renderReports(el);
    else if (modId === 'settings') await renderSettings(el);
  } catch (err) {
    el.innerHTML = `<div class="card"><div class="alert-warn alert-strip">${esc(err.message)}</div></div>`;
  }
}

// === MODULE 1: DASHBOARD ===
function buildSvgBarChart(series, valueKey, color, isMoney = false) {
  const max = Math.max(1, ...series.map((s) => Number(s[valueKey] || 0)));
  const w = 440; const h = 150; const barW = 40; const gap = 20;
  const bars = series.map((s, idx) => {
    const val = Number(s[valueKey] || 0);
    const bh = Math.max(8, Math.round((val / max) * 100));
    const x = 18 + idx * (barW + gap);
    const y = 115 - bh;
    const lblVal = isMoney ? (val / 1000000).toFixed(1) + 'jt' : val;
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="6" fill="${color}" />
      <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="10" fill="#0F2942" font-weight="700">${lblVal}</text>
      <text x="${x + barW / 2}" y="135" text-anchor="middle" font-size="10" fill="#52677A">${esc(s.label)}</text>
    `;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%; height:auto;">${bars}</svg>`;
}

async function renderDashboard(el) {
  const data = await api('/api/dashboard');
  state.notifications = data.notifications || [];
  document.getElementById('notif-dot').textContent = state.notifications.length;
  document.getElementById('notif-popover').innerHTML = state.notifications.map((n) => `
    <div class="notif-row">
      <strong>${esc(n.action)}</strong> — ${esc(n.details)}
      <div class="muted-small">${esc(n.username)} • ${esc(n.created_at)}</div>
    </div>
  `).join('') || '<div class="empty-state">Tidak ada notifikasi</div>';

  const k = data.kpis;
  el.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Dashboard ${esc(state.user.roleName)} — RS Bhumi Waras</h2>
        <p>Ringkasan real-time layanan pasien, jadwal dokter, antrean, dan performa rumah sakit.</p>
      </div>
      ${k.lowStockCount > 0 ? `<span class="badge badge-warn">⚠️ ${k.lowStockCount} Obat Stok Minimum</span>` : '<span class="badge badge-ok">Operasional Normal</span>'}
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="k-lbl">Total Pasien</div><div class="k-val">${k.totalPatients}</div><div class="k-sub">Terdaftar di RM</div></div>
      <div class="kpi-card"><div class="k-lbl">Total Dokter Aktif</div><div class="k-val">${k.totalDoctors}</div><div class="k-sub">Praktik Hari Ini</div></div>
      <div class="kpi-card"><div class="k-lbl">Pasien Hari Ini</div><div class="k-val">${k.todayPatients}</div><div class="k-sub">Kunjungan Tercatat</div></div>
      <div class="kpi-card"><div class="k-lbl">Pasien Rawat Inap</div><div class="k-val">${k.inpatientCount}</div><div class="k-sub">Sedang Dirawat</div></div>
      <div class="kpi-card"><div class="k-lbl">Kamar Tersedia</div><div class="k-val">${k.availableRooms}</div><div class="k-sub">Siap Huni</div></div>
      <div class="kpi-card"><div class="k-lbl">Total Pendapatan</div><div class="k-val">${rp(k.totalRevenue)}</div><div class="k-sub">Pembayaran Terkonfirmasi</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><span>Grafik Kunjungan Pasien (7 Hari)</span><span class="badge badge-blue">Real-Time</span></div>
        ${buildSvgBarChart(data.visitSeries, 'visits', '#004080', false)}
      </div>
      <div class="card">
        <div class="card-title"><span>Grafik Pendapatan Rumah Sakit</span><span class="badge badge-ok">Juta Rupiah</span></div>
        ${buildSvgBarChart(data.revenueSeries, 'amount', '#43A88B', true)}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><span>Jadwal Dokter Hari Ini</span></div>
        <table>
          <thead><tr><th>Dokter</th><th>Poli</th><th>Jadwal</th></tr></thead>
          <tbody>
            ${data.doctorSchedules.map((d) => `
              <tr>
                <td><strong>${esc(d.full_name)}</strong><div class="muted-small">${esc(d.specialization)}</div></td>
                <td>${esc(d.polyclinic_name)}</td>
                <td>${esc(d.day_of_week || '-')} (${esc(d.start_time || '')}–${esc(d.end_time || '')})</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title"><span>Daftar Antrean Pasien Terkini</span></div>
        <table>
          <thead><tr><th>No</th><th>Pasien</th><th>Poli</th><th>Status</th></tr></thead>
          <tbody>
            ${data.queues.length ? data.queues.map((q) => `
              <tr>
                <td><strong>${esc(q.queue_number)}</strong></td>
                <td>${esc(q.patient_name)}</td>
                <td>${esc(q.polyclinic_name)}</td>
                <td><span class="badge ${q.status === 'selesai' ? 'badge-ok' : 'badge-blue'}">${esc(q.status)}</span></td>
              </tr>
            `).join('') : '<tr><td colspan="4" class="empty-state">Belum ada antrean hari ini</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// === MODULE 2: DATA PASIEN ===
async function renderPatients(el) {
  const res = await api('/api/patients');
  const { slice, total, totalPages } = filterSortPaginate(res.data, ['medical_record_no', 'full_name', 'nik', 'phone', 'address']);
  const canEdit = hasRole('super_admin', 'admin', 'resepsionis', 'perawat');
  const canDelete = hasRole('super_admin', 'admin');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Data Pasien</h2><p>Nomor rekam medis otomatis, validasi anti-duplikasi NIK, dan riwayat kunjungan.</p></div>
      ${canEdit ? `<button class="btn-primary" onclick="openPatientModal()">+ Tambah Pasien</button>` : ''}
    </div>
    <div class="card">
      <table>
        <thead><tr>
          <th onclick="sortBy('medical_record_no')">No. RM ↕</th>
          <th onclick="sortBy('full_name')">Nama Pasien ↕</th>
          <th>NIK &amp; Gender</th>
          <th>Telepon &amp; Alamat</th>
          <th>Alergi</th>
          <th>Aksi</th>
        </tr></thead>
        <tbody>
          ${slice.length ? slice.map((p) => `
            <tr>
              <td><strong>${esc(p.medical_record_no)}</strong></td>
              <td><strong>${esc(p.full_name)}</strong><div class="muted-small">Lahir: ${esc(p.birth_date)} • Gol. ${esc(p.blood_type)}</div></td>
              <td>${esc(p.nik)}<div class="muted-small">${p.gender === 'L' ? 'Laki-laki' : 'Perempuan'}</div></td>
              <td>${esc(p.phone)}<div class="muted-small">${esc(p.address)}</div></td>
              <td><span class="badge ${p.allergy_notes.includes('Tidak') ? 'badge-ok' : 'badge-warn'}">${esc(p.allergy_notes)}</span></td>
              <td style="white-space:nowrap;">
                <button class="btn-outline-sm" onclick="viewPatientHistory(${p.id}, '${esc(p.full_name)}')">Riwayat</button>
                ${canEdit ? `<button class="btn-outline-sm" onclick='openPatientModal(${JSON.stringify(p).replace(/'/g, "&#39;")})'>Edit</button>` : ''}
                ${canDelete ? `<button class="btn-danger-sm" onclick="deletePatient(${p.id}, '${esc(p.full_name)}')">Hapus</button>` : ''}
              </td>
            </tr>
          `).join('') : '<tr><td colspan="6" class="empty-state">Tidak ada data pasien yang sesuai.</td></tr>'}
        </tbody>
      </table>
      ${paginationBarHtml(total, totalPages)}
    </div>
  `;
}

function openPatientModal(p = null) {
  openModal(p ? `Edit Pasien — ${p.medical_record_no}` : 'Tambah Pasien Baru', `
    <form id="patient-form">
      <div class="form-row">
        <div class="form-group"><label>NIK (16 Digit)</label><input id="pf-nik" value="${esc(p?.nik || '')}" ${p ? 'readonly' : 'required'} /></div>
        <div class="form-group"><label>Nama Lengkap</label><input id="pf-name" value="${esc(p?.full_name || '')}" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Jenis Kelamin</label><select id="pf-gender"><option value="L" ${p?.gender === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${p?.gender === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
        <div class="form-group"><label>Tanggal Lahir</label><input id="pf-dob" type="date" value="${esc(p?.birth_date || '1995-01-01')}" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>No. Telepon</label><input id="pf-phone" value="${esc(p?.phone || '')}" required /></div>
        <div class="form-group"><label>Golongan Darah</label><input id="pf-blood" value="${esc(p?.blood_type || 'O')}" /></div>
      </div>
      <div class="form-group"><label>Alamat Lengkap</label><input id="pf-addr" value="${esc(p?.address || '')}" required /></div>
      <div class="form-group"><label>Catatan Alergi</label><input id="pf-allergy" value="${esc(p?.allergy_notes || 'Tidak ada alergi tercatat')}" /></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn-primary">Simpan Data Pasien</button>
      </div>
    </form>
  `);
  document.getElementById('patient-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const payload = {
      nik: document.getElementById('pf-nik').value,
      fullName: document.getElementById('pf-name').value,
      gender: document.getElementById('pf-gender').value,
      birthDate: document.getElementById('pf-dob').value,
      phone: document.getElementById('pf-phone').value,
      bloodType: document.getElementById('pf-blood').value,
      address: document.getElementById('pf-addr').value,
      allergyNotes: document.getElementById('pf-allergy').value
    };
    try {
      if (p) await api(`/api/patients/${p.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/api/patients', { method: 'POST', body: JSON.stringify(payload) });
      closeModal();
      toast('Data pasien berhasil disimpan.');
      loadModule('patients');
    } catch (err) {
      toast(err.message, true);
    }
  };
}

async function deletePatient(id, name) {
  confirmDialog(`Yakin ingin menghapus data pasien "${name}"? Tindakan ini tercatat di audit trail.`, async () => {
    try {
      const res = await api(`/api/patients/${id}`, { method: 'DELETE' });
      toast(res.message);
      loadModule('patients');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

async function viewPatientHistory(id, name) {
  const res = await api(`/api/patients/${id}/history`);
  openModal(`Riwayat Kunjungan — ${name}`, res.data.length ? `
    <table>
      <thead><tr><th>No. Reg</th><th>Tanggal</th><th>Poli &amp; Dokter</th><th>Jenis</th><th>Status</th></tr></thead>
      <tbody>
        ${res.data.map((r) => `<tr><td>${esc(r.registration_no)}</td><td>${esc(r.visit_date)}</td><td>${esc(r.polyclinic_name)}<div class="muted-small">${esc(r.doctor_name)}</div></td><td>${esc(r.service_type)}</td><td><span class="badge badge-blue">${esc(r.status)}</span></td></tr>`).join('')}
      </tbody>
    </table>
  ` : '<div class="empty-state">Pasien belum memiliki riwayat kunjungan.</div>');
}

// === MODULE 3: DATA DOKTER ===
async function renderDoctors(el) {
  const [docRes, specRes] = await Promise.all([api('/api/doctors'), api('/api/specializations')]);
  const { slice, total, totalPages } = filterSortPaginate(docRes.data, ['full_name', 'specialization_name', 'str_number', 'sip_number']);
  const canEdit = hasRole('super_admin', 'admin');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Data Dokter &amp; Jadwal Praktik</h2><p>Manajemen dokter, nomor STR/SIP, tarif konsultasi, dan jadwal poliklinik.</p></div>
      ${canEdit ? `<button class="btn-primary" onclick='openDoctorModal(null, ${JSON.stringify(specRes.data)})'>+ Tambah Dokter</button>` : ''}
    </div>
    <div class="card">
      <table>
        <thead><tr><th>Dokter</th><th>Spesialisasi &amp; Poli</th><th>STR / SIP</th><th>Jadwal Praktik</th><th>Tarif</th><th>Status</th>${canEdit ? '<th>Aksi</th>' : ''}</tr></thead>
        <tbody>
          ${slice.map((d) => `
            <tr>
              <td><div style="display:flex; align-items:center; gap:8px;"><div class="avatar-circle">${esc(d.full_name.slice(4, 6).toUpperCase())}</div><strong>${esc(d.full_name)}</strong></div></td>
              <td>${esc(d.specialization_name)}<div class="muted-small">${esc(d.polyclinic_name)}</div></td>
              <td>${esc(d.str_number)}<div class="muted-small">${esc(d.sip_number)}</div></td>
              <td>${esc(d.day_of_week || '-')}<div class="muted-small">${esc(d.start_time || '')} – ${esc(d.end_time || '')}</div></td>
              <td>${rp(d.consultation_fee)}</td>
              <td><span class="badge ${d.status === 'aktif' ? 'badge-ok' : 'badge-err'}">${esc(d.status)}</span></td>
              ${canEdit ? `<td><button class="btn-outline-sm" onclick='openDoctorModal(${JSON.stringify(d).replace(/'/g, "&#39;")}, ${JSON.stringify(specRes.data)})'>Edit</button></td>` : ''}
            </tr>
          `).join('')}
        </tbody>
      </table>
      ${paginationBarHtml(total, totalPages)}
    </div>
  `;
}

function openDoctorModal(d, specs) {
  openModal(d ? `Edit Dokter — ${d.full_name}` : 'Tambah Dokter Baru', `
    <form id="doc-form">
      <div class="form-row">
        <div class="form-group"><label>Nama Lengkap &amp; Gelar</label><input id="df-name" value="${esc(d?.full_name || '')}" required /></div>
        <div class="form-group"><label>Spesialisasi / Poli</label>
          <select id="df-spec">${specs.map((s) => `<option value="${s.id}" ${d?.specialization_id === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.polyclinic_name)})</option>`).join('')}</select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Nomor STR</label><input id="df-str" value="${esc(d?.str_number || '')}" ${d ? 'readonly' : 'required'} /></div>
        <div class="form-group"><label>Nomor SIP</label><input id="df-sip" value="${esc(d?.sip_number || '')}" ${d ? 'readonly' : 'required'} /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Hari Praktik</label><input id="df-days" value="${esc(d?.day_of_week || 'Senin - Jumat')}" required /></div>
        <div class="form-group"><label>Tarif Konsultasi (Rp)</label><input id="df-fee" type="number" value="${esc(d?.consultation_fee || 150000)}" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Jam Mulai</label><input id="df-start" value="${esc(d?.start_time || '08:00')}" /></div>
        <div class="form-group"><label>Status</label><select id="df-status"><option value="aktif" ${d?.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="tidak_aktif" ${d?.status === 'tidak_aktif' ? 'selected' : ''}>Tidak Aktif</option></select></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn-primary">Simpan Dokter</button>
      </div>
    </form>
  `);
  document.getElementById('doc-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const payload = {
      fullName: document.getElementById('df-name').value,
      specializationId: Number(document.getElementById('df-spec').value),
      strNumber: document.getElementById('df-str').value,
      sipNumber: document.getElementById('df-sip').value,
      dayOfWeek: document.getElementById('df-days').value,
      startTime: document.getElementById('df-start').value,
      consultationFee: Number(document.getElementById('df-fee').value),
      status: document.getElementById('df-status').value
    };
    try {
      if (d) await api(`/api/doctors/${d.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/api/doctors', { method: 'POST', body: JSON.stringify(payload) });
      closeModal(); toast('Data dokter disimpan.'); loadModule('doctors');
    } catch (err) { toast(err.message, true); }
  };
}

// === MODULE 4: PENDAFTARAN ===
async function renderRegistrations(el) {
  const regRes = await api('/api/registrations');
  const canCreate = hasRole('super_admin', 'admin', 'resepsionis');
  const { slice, total, totalPages } = filterSortPaginate(regRes.data, ['registration_no', 'patient_name', 'doctor_name', 'polyclinic_name']);

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Pendaftaran Pasien</h2><p>Nomor registrasi otomatis, pembuatan antrean poli, dan cetak bukti pendaftaran.</p></div>
      ${canCreate ? `<button class="btn-primary" onclick="openRegistrationModal()">+ Daftarkan Kunjungan</button>` : ''}
    </div>
    <div class="card">
      <table>
        <thead><tr><th>No. Registrasi</th><th>Pasien</th><th>Poli &amp; Dokter</th><th>Tgl &amp; Layanan</th><th>Antrean</th><th>Aksi</th></tr></thead>
        <tbody>
          ${slice.length ? slice.map((r) => `
            <tr>
              <td><strong>${esc(r.registration_no)}</strong></td>
              <td><strong>${esc(r.patient_name)}</strong><div class="muted-small">${esc(r.medical_record_no)}</div></td>
              <td>${esc(r.polyclinic_name)}<div class="muted-small">${esc(r.doctor_name)}</div></td>
              <td>${esc(r.visit_date)}<div class="muted-small">${esc(r.service_type)}</div></td>
              <td><span class="badge badge-blue">${esc(r.queue_number || '-')} (${esc(r.queue_status || r.status)})</span></td>
              <td><button class="btn-outline-sm" onclick='printRegistrationSlip(${JSON.stringify(r).replace(/'/g, "&#39;")})'>🖨️ Cetak Bukti</button></td>
            </tr>
          `).join('') : '<tr><td colspan="6" class="empty-state">Belum ada data pendaftaran.</td></tr>'}
        </tbody>
      </table>
      ${paginationBarHtml(total, totalPages)}
    </div>
  `;
}

async function openRegistrationModal() {
  const [pats, docs] = await Promise.all([api('/api/patients'), api('/api/doctors')]);
  const activeDocs = docs.data.filter((d) => d.status === 'aktif');
  openModal('Pendaftaran Kunjungan Pasien', `
    <form id="reg-form">
      <div class="form-group"><label>Pilih Pasien</label>
        <select id="rf-pat">${pats.data.map((p) => `<option value="${p.id}">${esc(p.medical_record_no)} — ${esc(p.full_name)}</option>`).join('')}</select>
      </div>
      <div class="form-group"><label>Pilih Dokter &amp; Poliklinik</label>
        <select id="rf-doc">${activeDocs.map((d) => `<option value="${d.id}">${esc(d.full_name)} (${esc(d.polyclinic_name)})</option>`).join('')}</select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Tanggal Kunjungan</label><input id="rf-date" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></div>
        <div class="form-group"><label>Jenis Pelayanan</label><select id="rf-type"><option value="rawat_jalan">Rawat Jalan</option><option value="rawat_inap">Rawat Inap</option></select></div>
      </div>
      <div class="form-group"><label>Keluhan Awal</label><input id="rf-comp" value="Konsultasi dan pemeriksaan kesehatan" required /></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn-primary">Simpan &amp; Terbitkan Antrean</button>
      </div>
    </form>
  `);
  document.getElementById('reg-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/registrations', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(document.getElementById('rf-pat').value),
          doctorId: Number(document.getElementById('rf-doc').value),
          visitDate: document.getElementById('rf-date').value,
          serviceType: document.getElementById('rf-type').value,
          complaint: document.getElementById('rf-comp').value
        })
      });
      closeModal();
      toast(`Pendaftaran ${res.data.registrationNo} sukses! Nomor Antrean: ${res.data.queueNumber}`);
      loadModule('registrations');
    } catch (err) { toast(err.message, true); }
  };
}

function printRegistrationSlip(r) {
  printHtmlDoc(`
    <h2>RUMAH SAKIT BHUMI WARAS</h2>
    <p><em>Bhumi Waras International Hospital — Bukti Pendaftaran Pasien</em></p><hr/><br/>
    <p><strong>No. Registrasi:</strong> ${esc(r.registration_no)}</p>
    <p><strong>Nomor Antrean:</strong> <span style="font-size:22px;font-weight:bold;">${esc(r.queue_number)}</span></p>
    <p><strong>No. Rekam Medis:</strong> ${esc(r.medical_record_no)}</p>
    <p><strong>Nama Pasien:</strong> ${esc(r.patient_name)}</p>
    <p><strong>Poliklinik / Dokter:</strong> ${esc(r.polyclinic_name)} — ${esc(r.doctor_name)}</p>
    <p><strong>Tanggal Kunjungan:</strong> ${esc(r.visit_date)} (${esc(r.service_type)})</p>
  `);
}

// === MODULE 5: ANTREAN ===
async function renderQueues(el) {
  const res = await api('/api/queues');
  const activeCall = res.data.find((q) => q.status === 'dipanggil');
  el.innerHTML = `
    <div class="page-head">
      <div><h2>Antrean Pasien Real-Time</h2><p>Panggil pasien dan pantau status menunggu, dipanggil, diperiksa, hingga selesai.</p></div>
      <button class="btn-secondary" onclick="loadModule('queues')">🔄 Segarkan Antrean</button>
    </div>
    ${activeCall ? `<div class="alert-info alert-strip"><span>📢 <strong>SEDANG DIPANGGIL:</strong> Nomor <strong>${esc(activeCall.queue_number)}</strong> (${esc(activeCall.patient_name)}) menuju <strong>${esc(activeCall.polyclinic_name)}</strong></span></div>` : ''}
    <div class="card">
      <table>
        <thead><tr><th>No. Antrean</th><th>Pasien</th><th>Poli &amp; Dokter</th><th>Status</th><th>Kontrol Antrean</th></tr></thead>
        <tbody>
          ${res.data.map((q) => `
            <tr>
              <td><strong style="font-size:15px;">${esc(q.queue_number)}</strong></td>
              <td><strong>${esc(q.patient_name)}</strong><div class="muted-small">${esc(q.medical_record_no)}</div></td>
              <td>${esc(q.polyclinic_name)}<div class="muted-small">${esc(q.doctor_name)}</div></td>
              <td><span class="badge ${q.status === 'selesai' ? 'badge-ok' : (q.status === 'dipanggil' ? 'badge-warn' : 'badge-blue')}">${esc(q.status)}</span></td>
              <td style="white-space:nowrap;">
                <button class="btn-primary" style="padding:5px 10px;font-size:11.5px;" onclick="updateQueueStatus(${q.id}, 'dipanggil')">📢 Panggil</button>
                <button class="btn-secondary" style="padding:5px 10px;font-size:11.5px;" onclick="updateQueueStatus(${q.id}, 'diperiksa')">Periksa</button>
                <button class="btn-teal" style="padding:5px 10px;font-size:11.5px;" onclick="updateQueueStatus(${q.id}, 'selesai')">Selesai</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function updateQueueStatus(id, status) {
  try {
    const res = await api(`/api/queues/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast(res.message);
    loadModule('queues');
  } catch (err) { toast(err.message, true); }
}

// === MODULE 6: REKAM MEDIS ===
async function renderMedicalRecords(el) {
  const res = await api('/api/medical-records');
  const canWrite = hasRole('super_admin', 'dokter', 'perawat');
  const { slice, total, totalPages } = filterSortPaginate(res.data, ['patient_name', 'medical_record_no', 'diagnosis_name', 'chief_complaint']);

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Rekam Medis Elektronik</h2><p>Akses terbatas tenaga medis berwenang (RBAC) &amp; integrasi E-Prescription.</p></div>
      ${canWrite ? `<button class="btn-primary" onclick="openMedicalRecordModal()">+ Catat Pemeriksaan &amp; Resep</button>` : ''}
    </div>
    <div class="card">
      <table>
        <thead><tr><th>Tanggal &amp; RM</th><th>Pasien &amp; Dokter</th><th>Keluhan &amp; Alergi</th><th>Diagnosis (ICD-10)</th><th>Tindakan &amp; Resep</th></tr></thead>
        <tbody>
          ${slice.length ? slice.map((m) => `
            <tr>
              <td><strong>${esc(m.visit_date)}</strong><div class="muted-small">${esc(m.medical_record_no)}</div></td>
              <td><strong>${esc(m.patient_name)}</strong><div class="muted-small">${esc(m.doctor_name)}</div></td>
              <td>${esc(m.chief_complaint)}<div class="muted-small">Alergi: ${esc(m.allergy_history)}</div></td>
              <td><span class="badge badge-blue">${esc(m.icd10_code)}</span> ${esc(m.diagnosis_name)}</td>
              <td>${esc(m.medical_action)} (${rp(m.action_fee)})<div class="muted-small">${m.prescription_no ? `Resep: <strong>${esc(m.prescription_no)}</strong> (${esc(m.rx_status)})` : 'Tanpa resep'}</div></td>
            </tr>
          `).join('') : '<tr><td colspan="5" class="empty-state">Belum ada catatan rekam medis.</td></tr>'}
        </tbody>
      </table>
      ${paginationBarHtml(total, totalPages)}
    </div>
  `;
}

async function openMedicalRecordModal() {
  const [pats, meds] = await Promise.all([api('/api/patients'), api('/api/medicines')]);
  const isDoctor = hasRole('super_admin', 'dokter');
  openModal('Catat Rekam Medis & Diagnosis', `
    <form id="mr-form">
      <div class="form-group"><label>Pasien</label>
        <select id="mr-pat">${pats.data.map((p) => `<option value="${p.id}">${esc(p.medical_record_no)} — ${esc(p.full_name)} (Alergi: ${esc(p.allergy_notes)})</option>`).join('')}</select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Keluhan Utama</label><input id="mr-comp" required /></div>
        <div class="form-group"><label>Tanda Vital</label><input id="mr-vital" value="TD 120/80, N 82, S 36.7C" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Kode ICD-10</label><input id="mr-icd" value="J06.9" required /></div>
        <div class="form-group"><label>Nama Diagnosis</label><input id="mr-diag" placeholder="contoh: ISPA Akut" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Tindakan Medis</label><input id="mr-act" value="Pemeriksaan Fisik & Edukasi" /></div>
        <div class="form-group"><label>Biaya Tindakan (Rp)</label><input id="mr-fee" type="number" value="75000" /></div>
      </div>
      <div class="form-group"><label>Catatan Klinis</label><textarea id="mr-notes" rows="2"></textarea></div>
      ${isDoctor ? `
        <div style="border-top:1px solid var(--bw-border); padding-top:12px; margin-top:8px;">
          <label>Resep Obat Elektronik (Opsional — Terkirim ke Farmasi)</label>
          <div class="form-row">
            <select id="mr-med"><option value="">-- Tanpa Resep Obat --</option>${meds.data.map((m) => `<option value="${m.id}">${esc(m.name)} (Stok: ${m.stock})</option>`).join('')}</select>
            <input id="mr-qty" type="number" min="1" value="1" placeholder="Qty" />
          </div>
        </div>
      ` : ''}
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn-primary">Simpan Rekam Medis</button>
      </div>
    </form>
  `);
  document.getElementById('mr-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const medId = document.getElementById('mr-med')?.value;
    const prescriptionItems = medId ? [{ medicineId: Number(medId), quantity: Number(document.getElementById('mr-qty').value || 1), dosage: '3 x 1 sesudah makan' }] : [];
    try {
      const res = await api('/api/medical-records', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(document.getElementById('mr-pat').value),
          chiefComplaint: document.getElementById('mr-comp').value,
          vitalSigns: document.getElementById('mr-vital').value,
          icd10Code: document.getElementById('mr-icd').value,
          diagnosisName: document.getElementById('mr-diag').value,
          medicalAction: document.getElementById('mr-act').value,
          actionFee: Number(document.getElementById('mr-fee').value || 0),
          clinicalNotes: document.getElementById('mr-notes').value,
          prescriptionItems
        })
      });
      closeModal(); toast(res.message); loadModule('medical_records');
    } catch (err) { toast(err.message, true); }
  };
}

// === MODULE 7: RAWAT INAP ===
async function renderInpatient(el) {
  const [roomsRes, admRes] = await Promise.all([api('/api/rooms'), api('/api/admissions')]);
  const canAdmit = hasRole('super_admin', 'admin', 'perawat', 'dokter');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Rawat Inap &amp; Manajemen Kamar</h2><p>Ketersediaan kamar VIP, Kelas 1, Kelas 2, Kelas 3 serta riwayat masuk/keluar pasien.</p></div>
      ${canAdmit ? `<button class="btn-primary" onclick="openAdmitModal()">+ Terima Pasien Rawat Inap</button>` : ''}
    </div>

    <div class="rooms-grid">
      ${roomsRes.data.map((r) => `
        <div class="room-card ${r.status === 'terisi' ? 'occupied' : 'available'}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${esc(r.room_number)}</strong>
            <span class="badge ${r.status === 'tersedia' ? 'badge-ok' : 'badge-blue'}">${esc(r.status)}</span>
          </div>
          <div class="muted-small">Kelas: <strong>${esc(r.room_class)}</strong> • Kapasitas ${r.capacity} bed</div>
          <div style="font-weight:700; color:var(--bw-navy); font-size:13px;">${rp(r.daily_rate)} / hari</div>
        </div>
      `).join('')}
    </div>

    <div class="card">
      <div class="card-title"><span>Data Pasien Rawat Inap &amp; Riwayat Kamar</span></div>
      <table>
        <thead><tr><th>Pasien</th><th>Kamar &amp; Kelas</th><th>DPJP</th><th>Masuk / Keluar</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          ${admRes.data.map((a) => `
            <tr>
              <td><strong>${esc(a.patient_name)}</strong><div class="muted-small">${esc(a.medical_record_no)}</div></td>
              <td>${esc(a.room_number)} (${esc(a.room_class)})</td>
              <td>${esc(a.doctor_name)}</td>
              <td>Masuk: ${esc(a.admit_date)}<div class="muted-small">Keluar: ${esc(a.discharge_date || '-')}</div></td>
              <td><span class="badge ${a.status === 'dirawat' ? 'badge-blue' : 'badge-ok'}">${esc(a.status)}</span></td>
              <td>${a.status === 'dirawat' && canAdmit ? `<button class="btn-teal" onclick="dischargePatient(${a.id})">Pulangkan &amp; Hitung Biaya</button>` : '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function openAdmitModal() {
  const [pats, rooms, docs] = await Promise.all([api('/api/patients'), api('/api/rooms'), api('/api/doctors')]);
  const avail = rooms.data.filter((r) => r.status === 'tersedia');
  if (!avail.length) return toast('Semua kamar sedang terisi!', true);
  openModal('Penerimaan Rawat Inap', `
    <form id="adm-form">
      <div class="form-group"><label>Pasien</label><select id="af-pat">${pats.data.map((p) => `<option value="${p.id}">${esc(p.medical_record_no)} — ${esc(p.full_name)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Pilih Kamar Tersedia</label><select id="af-room">${avail.map((r) => `<option value="${r.id}">${esc(r.room_number)} (${esc(r.room_class)} - ${rp(r.daily_rate)}/hari)</option>`).join('')}</select></div>
      <div class="form-group"><label>Dokter Penanggung Jawab (DPJP)</label><select id="af-doc">${docs.data.map((d) => `<option value="${d.id}">${esc(d.full_name)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Catatan Masuk</label><input id="af-notes" value="Observasi rawat inap" /></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" onclick="closeModal()">Batal</button><button type="submit" class="btn-primary">Simpan Rawat Inap</button></div>
    </form>
  `);
  document.getElementById('adm-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/admissions', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(document.getElementById('af-pat').value),
          roomId: Number(document.getElementById('af-room').value),
          doctorId: Number(document.getElementById('af-doc').value),
          notes: document.getElementById('af-notes').value
        })
      });
      closeModal(); toast(res.message); loadModule('inpatient');
    } catch (err) { toast(err.message, true); }
  };
}

async function dischargePatient(id) {
  confirmDialog('Konfirmasi pemulangan pasien? Biaya kamar otomatis ditambahkan ke tagihan.', async () => {
    try {
      const res = await api(`/api/admissions/${id}/discharge`, { method: 'PATCH' });
      toast(res.message); loadModule('inpatient');
    } catch (err) { toast(err.message, true); }
  });
}

// === MODULE 8: FARMASI ===
async function renderPharmacy(el) {
  const [medRes, rxRes] = await Promise.all([api('/api/medicines'), api('/api/prescriptions')]);
  const today = new Date();
  const lowOrExp = medRes.data.filter((m) => m.stock <= m.min_stock || (new Date(m.expiry_date) - today) / 86400000 <= 30);
  const canManage = hasRole('super_admin', 'admin', 'apoteker');
  const canDispense = hasRole('super_admin', 'apoteker');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Farmasi &amp; E-Prescription Atomik</h2><p>Stok obat, peringatan kedaluwarsa/minimum, serta pengeluaran obat anti over-dispensing.</p></div>
      ${canManage ? `<button class="btn-primary" onclick="openMedicineModal()">+ Tambah Obat</button>` : ''}
    </div>
    ${lowOrExp.length ? `<div class="alert-warn alert-strip">⚠️ <strong>Peringatan Farmasi:</strong> ${lowOrExp.map((m) => `${m.name} (Stok: ${m.stock}, Exp: ${m.expiry_date})`).join(' | ')}</div>` : ''}

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><span>Resep Elektronik dari Dokter</span><span class="badge badge-blue">Atomic Lock</span></div>
        <table>
          <thead><tr><th>No. Resep</th><th>Pasien &amp; Item Obat</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${rxRes.data.map((rx) => `
              <tr>
                <td><strong>${esc(rx.prescription_no)}</strong><div class="muted-small">${esc(rx.doctor_name)}</div></td>
                <td><strong>${esc(rx.patient_name)}</strong>${rx.items.map((it) => `<div class="muted-small">• ${esc(it.medicine_name)} x ${it.quantity} (${esc(it.dosage)})</div>`).join('')}</td>
                <td><span class="badge ${rx.status === 'DISPENSED' ? 'badge-ok' : 'badge-warn'}">${esc(rx.status)}</span></td>
                <td>${rx.status === 'PENDING' && canDispense ? `<button class="btn-primary" style="padding:6px 10px;font-size:11.5px;" onclick="dispenseRx(${rx.id})">Proses &amp; Potong Stok</button>` : '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title"><span>Katalog &amp; Stok Obat</span></div>
        <table>
          <thead><tr><th>Kode &amp; Nama</th><th>Harga</th><th>Stok</th><th>Kedaluwarsa</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead>
          <tbody>
            ${medRes.data.map((m) => `
              <tr>
                <td><strong>${esc(m.name)}</strong><div class="muted-small">${esc(m.medicine_code)} • ${esc(m.category)}</div></td>
                <td>${rp(m.price)}</td>
                <td><span class="badge ${m.stock <= m.min_stock ? 'badge-err' : 'badge-ok'}">${m.stock} ${esc(m.unit)}</span></td>
                <td>${esc(m.expiry_date)}</td>
                ${canManage ? `<td><button class="btn-outline-sm" onclick='openMedicineModal(${JSON.stringify(m).replace(/'/g, "&#39;")})'>Stok</button></td>` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openMedicineModal(m = null) {
  openModal(m ? `Kelola Obat — ${m.name}` : 'Tambah Obat Baru', `
    <form id="med-form">
      <div class="form-row">
        <div class="form-group"><label>Kode Obat</label><input id="mf-code" value="${esc(m?.medicine_code || '')}" ${m ? 'readonly' : 'required'} /></div>
        <div class="form-group"><label>Nama Obat</label><input id="mf-name" value="${esc(m?.name || '')}" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Kategori</label><input id="mf-cat" value="${esc(m?.category || 'Antibiotik')}" /></div>
        <div class="form-group"><label>Harga Satuan (Rp)</label><input id="mf-price" type="number" value="${esc(m?.price || 20000)}" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Stok Saat Ini</label><input id="mf-stock" type="number" value="${esc(m?.stock ?? 50)}" required /></div>
        <div class="form-group"><label>Stok Minimum</label><input id="mf-min" type="number" value="${esc(m?.min_stock ?? 20)}" /></div>
      </div>
      <div class="form-group"><label>Tanggal Kedaluwarsa</label><input id="mf-exp" type="date" value="${esc(m?.expiry_date || '2027-12-31')}" required /></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" onclick="closeModal()">Batal</button><button type="submit" class="btn-primary">Simpan Obat</button></div>
    </form>
  `);
  document.getElementById('med-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const payload = {
      medicineCode: document.getElementById('mf-code').value,
      name: document.getElementById('mf-name').value,
      category: document.getElementById('mf-cat').value,
      price: Number(document.getElementById('mf-price').value),
      stock: Number(document.getElementById('mf-stock').value),
      minStock: Number(document.getElementById('mf-min').value),
      expiryDate: document.getElementById('mf-exp').value
    };
    try {
      if (m) await api(`/api/medicines/${m.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/api/medicines', { method: 'POST', body: JSON.stringify(payload) });
      closeModal(); toast('Data obat disimpan.'); loadModule('pharmacy');
    } catch (err) { toast(err.message, true); }
  };
}

async function dispenseRx(id) {
  try {
    const res = await api(`/api/prescriptions/${id}/dispense`, { method: 'POST' });
    toast(res.message); loadModule('pharmacy');
  } catch (err) { toast(err.message, true); }
}

// === MODULE 9: LABORATORIUM ===
async function renderLaboratory(el) {
  const res = await api('/api/lab-requests');
  const canRequest = hasRole('super_admin', 'admin', 'dokter', 'petugas_lab');
  const canValidate = hasRole('super_admin', 'petugas_lab');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Laboratorium Klinik</h2><p>Permintaan pemeriksaan, penginputan hasil, dan validasi petugas laboratorium.</p></div>
      ${canRequest ? `<button class="btn-primary" onclick="openLabRequestModal()">+ Permintaan Lab Baru</button>` : ''}
    </div>
    <div class="card">
      <table>
        <thead><tr><th>No. Lab</th><th>Pasien &amp; Pengirim</th><th>Jenis Pemeriksaan</th><th>Hasil &amp; Validasi</th><th>Aksi</th></tr></thead>
        <tbody>
          ${res.data.length ? res.data.map((l) => `
            <tr>
              <td><strong>${esc(l.request_no)}</strong><div class="muted-small">${esc(l.request_date)}</div></td>
              <td><strong>${esc(l.patient_name)}</strong><div class="muted-small">${esc(l.doctor_name)}</div></td>
              <td>${esc(l.test_type)}<div class="muted-small">${rp(l.lab_fee)}</div></td>
              <td>${l.result_summary ? `<strong>${esc(l.result_summary)}</strong><div class="muted-small">Validator: ${esc(l.validator_name || '-')}</div>` : '<span class="badge badge-warn">Menunggu Hasil</span>'}</td>
              <td>${l.status !== 'tervalidasi' && canValidate ? `<button class="btn-primary" style="padding:6px 10px;font-size:11.5px;" onclick="openLabResultModal(${l.id}, '${esc(l.test_type)}')">Input &amp; Validasi</button>` : '<span class="badge badge-ok">Tervalidasi</span>'}</td>
            </tr>
          `).join('') : '<tr><td colspan="5" class="empty-state">Belum ada permintaan laboratorium.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

async function openLabRequestModal() {
  const pats = await api('/api/patients');
  openModal('Permintaan Pemeriksaan Lab', `
    <form id="lab-req-form">
      <div class="form-group"><label>Pasien</label><select id="lr-pat">${pats.data.map((p) => `<option value="${p.id}">${esc(p.medical_record_no)} — ${esc(p.full_name)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Jenis Pemeriksaan</label><input id="lr-type" placeholder="contoh: Hematologi Lengkap / Kimia Klinik" required /></div>
      <div class="form-group"><label>Biaya Pemeriksaan (Rp)</label><input id="lr-fee" type="number" value="150000" required /></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" onclick="closeModal()">Batal</button><button type="submit" class="btn-primary">Kirim Permintaan</button></div>
    </form>
  `);
  document.getElementById('lab-req-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/lab-requests', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(document.getElementById('lr-pat').value),
          testType: document.getElementById('lr-type').value,
          labFee: Number(document.getElementById('lr-fee').value)
        })
      });
      closeModal(); toast(res.message); loadModule('laboratory');
    } catch (err) { toast(err.message, true); }
  };
}

function openLabResultModal(reqId, testType) {
  openModal(`Validasi Hasil Lab — ${testType}`, `
    <form id="lab-res-form">
      <div class="form-group"><label>Ringkasan Hasil Laboratorium</label><textarea id="lres-sum" rows="3" required></textarea></div>
      <div class="form-group"><label>Nilai Rujukan Normal</label><input id="lres-ref" value="Sesuai rentang normal klinis" /></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" onclick="closeModal()">Batal</button><button type="submit" class="btn-primary">Simpan &amp; Validasi Hasil</button></div>
    </form>
  `);
  document.getElementById('lab-res-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api(`/api/lab-requests/${reqId}/result`, {
        method: 'POST',
        body: JSON.stringify({
          resultSummary: document.getElementById('lres-sum').value,
          referenceRange: document.getElementById('lres-ref').value
        })
      });
      closeModal(); toast(res.message); loadModule('laboratory');
    } catch (err) { toast(err.message, true); }
  };
}

// === MODULE 10: PEMBAYARAN ===
async function renderBilling(el) {
  const res = await api('/api/invoices');
  const canPay = hasRole('super_admin', 'admin', 'kasir');
  el.innerHTML = `
    <div class="page-head">
      <div><h2>Kasir &amp; Pembayaran Terpadu</h2><p>Rincian otomatis biaya konsultasi, tindakan, kamar, obat, dan lab serta cetak kuitansi.</p></div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>No. Invoice</th><th>Pasien</th><th>Rincian Biaya</th><th>Total Tagihan</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          ${res.data.length ? res.data.map((inv) => `
            <tr>
              <td><strong>${esc(inv.invoice_no)}</strong><div class="muted-small">${esc(inv.payment_no || '')}</div></td>
              <td><strong>${esc(inv.patient_name)}</strong><div class="muted-small">${esc(inv.medical_record_no)}</div></td>
              <td>
                <div class="muted-small">Konsul: ${rp(inv.consultation_fee)} | Tindakan: ${rp(inv.action_fee)}</div>
                <div class="muted-small">Kamar: ${rp(inv.room_fee)} | Obat: ${rp(inv.medicine_fee)} | Lab: ${rp(inv.lab_fee)}</div>
              </td>
              <td><strong>${rp(inv.total_amount)}</strong></td>
              <td><span class="badge ${inv.status === 'lunas' ? 'badge-ok' : 'badge-warn'}">${esc(inv.status.toUpperCase())}</span></td>
              <td style="white-space:nowrap;">
                ${inv.status === 'belum_lunas' && canPay ? `<button class="btn-primary" style="padding:6px 10px;font-size:11.5px;" onclick="openPayModal(${inv.id}, '${esc(inv.invoice_no)}', ${inv.total_amount})">Bayar</button>` : ''}
                <button class="btn-outline-sm" onclick='printInvoice(${JSON.stringify(inv).replace(/'/g, "&#39;")})'>🖨️ Kuitansi</button>
              </td>
            </tr>
          `).join('') : '<tr><td colspan="6" class="empty-state">Belum ada tagihan.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

function openPayModal(id, invNo, total) {
  openModal(`Pembayaran Tagihan — ${invNo}`, `
    <form id="pay-form">
      <p style="margin-bottom:12px;">Total yang harus dibayar: <strong style="font-size:18px;color:var(--bw-navy);">${rp(total)}</strong></p>
      <div class="form-group"><label>Metode Pembayaran</label>
        <select id="pay-method"><option value="tunai">Tunai (Cash)</option><option value="transfer">Transfer Bank / QRIS</option></select>
      </div>
      <div class="modal-actions"><button type="button" class="btn-secondary" onclick="closeModal()">Batal</button><button type="submit" class="btn-primary">Konfirmasi Pelunasan</button></div>
    </form>
  `);
  document.getElementById('pay-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api(`/api/invoices/${id}/pay`, { method: 'POST', body: JSON.stringify({ method: document.getElementById('pay-method').value }) });
      closeModal(); toast(res.message); loadModule('billing');
    } catch (err) { toast(err.message, true); }
  };
}

function printInvoice(inv) {
  printHtmlDoc(`
    <h2>RUMAH SAKIT BHUMI WARAS</h2>
    <p><em>Kuitansi Resmi Pembayaran Layanan Medis</em></p><hr/><br/>
    <p><strong>No. Invoice:</strong> ${esc(inv.invoice_no)} | <strong>Status:</strong> ${esc(inv.status.toUpperCase())}</p>
    <p><strong>Pasien:</strong> ${esc(inv.patient_name)} (${esc(inv.medical_record_no)})</p><br/>
    <table style="width:100%; border-collapse:collapse;">
      <tr><th>Komponen Biaya</th><th>Nominal</th></tr>
      <tr><td>Biaya Konsultasi Dokter</td><td>${rp(inv.consultation_fee)}</td></tr>
      <tr><td>Biaya Tindakan Medis</td><td>${rp(inv.action_fee)}</td></tr>
      <tr><td>Biaya Rawat Inap / Kamar</td><td>${rp(inv.room_fee)}</td></tr>
      <tr><td>Biaya Obat Farmasi</td><td>${rp(inv.medicine_fee)}</td></tr>
      <tr><td>Biaya Pemeriksaan Laboratorium</td><td>${rp(inv.lab_fee)}</td></tr>
      <tr><th>TOTAL TAGIHAN</th><th>${rp(inv.total_amount)}</th></tr>
    </table>
  `);
}

// === MODULE 11: LAPORAN ===
async function renderReports(el) {
  el.innerHTML = `
    <div class="page-head">
      <div><h2>Pusat Laporan &amp; Ekspor</h2><p>Laporan pasien, kunjungan, rawat inap, pendapatan, obat, dan lab dengan ekspor Excel (CSV) &amp; PDF.</p></div>
    </div>
    <div class="card">
      <div class="form-row" style="grid-template-columns: 1.3fr 1fr 1fr auto auto; align-items:end; gap:10px;">
        <div class="form-group" style="margin:0;"><label>Jenis Laporan</label>
          <select id="rep-type">
            <option value="visits">Laporan Kunjungan</option>
            <option value="patients">Laporan Data Pasien</option>
            <option value="inpatient">Laporan Rawat Inap</option>
            <option value="revenue">Laporan Pendapatan</option>
            <option value="medicine_usage">Laporan Penggunaan Obat</option>
            <option value="laboratory">Laporan Pemeriksaan Lab</option>
          </select>
        </div>
        <div class="form-group" style="margin:0;"><label>Dari Tanggal</label><input id="rep-from" type="date" value="2026-01-01" /></div>
        <div class="form-group" style="margin:0;"><label>Sampai Tanggal</label><input id="rep-to" type="date" value="2026-12-31" /></div>
        <button class="btn-primary" onclick="fetchReportData()">Tampilkan</button>
        <div style="display:flex; gap:6px;">
          <button class="btn-teal" onclick="exportReportCsv()">📊 Excel (CSV)</button>
          <button class="btn-secondary" onclick="exportReportPdf()">📄 PDF</button>
        </div>
      </div>
      <div id="rep-table-wrap" style="margin-top:18px;"></div>
    </div>
  `;
  fetchReportData();
}

async function fetchReportData() {
  const type = document.getElementById('rep-type').value;
  const from = document.getElementById('rep-from').value;
  const to = document.getElementById('rep-to').value;
  const res = await api(`/api/reports?type=${type}&from=${from}&to=${to}`);
  const wrap = document.getElementById('rep-table-wrap');
  if (!res.data.length) {
    wrap.innerHTML = '<div class="empty-state">Tidak ada data pada rentang tanggal ini.</div>';
    return;
  }
  const cols = Object.keys(res.data[0]);
  wrap.innerHTML = `
    <table id="rep-rendered-table">
      <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${res.data.map((r) => `<tr>${cols.map((c) => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
  `;
}

async function exportReportCsv() {
  const type = document.getElementById('rep-type').value;
  const from = document.getElementById('rep-from').value;
  const to = document.getElementById('rep-to').value;
  const res = await fetch(`/api/reports?type=${type}&from=${from}&to=${to}&format=csv`, {
    headers: { Authorization: `Bearer ${state.token}` }
  });
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `laporan_${type}_bhumi_waras.csv`;
  a.click();
  toast('File CSV/Excel berhasil diunduh.');
}

function exportReportPdf() {
  const tbl = document.getElementById('rep-rendered-table');
  if (!tbl) return toast('Tampilkan laporan terlebih dahulu.', true);
  printHtmlDoc(`<h2>Laporan Resmi — RUMAH SAKIT BHUMI WARAS</h2><p>Tanggal cetak: ${new Date().toLocaleString('id-ID')}</p><br/>${tbl.outerHTML}`);
}

// === MODULE 12: PENGATURAN, KEAMANAN, BACKUP & STANDAR INTERNASIONAL ===
async function renderSettings(el) {
  const [setRes, usersRes, logsRes] = await Promise.all([api('/api/settings'), api('/api/users'), api('/api/activity-logs')]);
  const s = setRes.data;
  const isSuper = hasRole('super_admin');

  el.innerHTML = `
    <div class="page-head">
      <div><h2>Pengaturan, Keamanan &amp; Standar Internasional</h2><p>Profil RS, manajemen akun/2FA, audit trail, backup database, serta kesiapan standar kesehatan global.</p></div>
      ${isSuper ? `<button class="btn-primary" onclick="downloadBackup()">💾 Backup Database (.sqlite)</button>` : ''}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><span>Profil Rumah Sakit</span></div>
        <form id="set-form">
          <div class="form-group"><label>Nama Rumah Sakit</label><input id="sf-name" value="${esc(s.hospital_name)}" /></div>
          <div class="form-group"><label>Alamat</label><input id="sf-addr" value="${esc(s.address)}" /></div>
          <div class="form-row">
            <div class="form-group"><label>Telepon</label><input id="sf-phone" value="${esc(s.phone)}" /></div>
            <div class="form-group"><label>Bahasa Default</label><select id="sf-lang"><option value="id" ${s.default_language === 'id' ? 'selected' : ''}>Indonesia</option><option value="en" ${s.default_language === 'en' ? 'selected' : ''}>English</option></select></div>
          </div>
          <button type="submit" class="btn-primary">Simpan Profil RS</button>
        </form>
      </div>

      <div class="card">
        <div class="card-title"><span>Kesiapan Standar Internasional</span><button class="btn-outline-sm" onclick="previewFhir()">Lihat JSON HL7 FHIR</button></div>
        <p style="font-size:12.5px; color:var(--bw-muted); margin-bottom:10px;">
          Arsitektur dirancang mengikuti acuan <strong>JCI</strong>, <strong>HL7 FHIR</strong>, <strong>SATUSEHAT</strong>, <strong>ISO 27001</strong>, dan <strong>DICOM</strong>. <em>Catatan kepatuhan: fitur kesiapan ini merupakan rancangan teknis dan bukan klaim sertifikasi atau akreditasi resmi.</em>
        </p>
        <pre id="fhir-preview-box" style="background:var(--bw-bg);padding:10px;border-radius:8px;font-size:11px;max-height:170px;overflow:auto;">Klik "Lihat JSON HL7 FHIR" untuk memeriksa contoh payload FHIR R4 Patient dari database.</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>Manajemen Pengguna, Role &amp; 2FA</span></div>
      <table>
        <thead><tr><th>Pengguna</th><th>Role</th><th>Status</th><th>2FA</th><th>Kontrol Keamanan</th></tr></thead>
        <tbody>
          ${usersRes.data.map((u) => `
            <tr>
              <td><strong>${esc(u.full_name)}</strong><div class="muted-small">${esc(u.username)} • ${esc(u.email)}</div></td>
              <td><span class="badge badge-blue">${esc(u.role_name)}</span></td>
              <td><span class="badge ${u.is_active ? 'badge-ok' : 'badge-err'}">${u.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
              <td><span class="badge ${u.two_factor_enabled ? 'badge-ok' : 'badge-warn'}">${u.two_factor_enabled ? '2FA Aktif' : 'Nonaktif'}</span></td>
              <td><button class="btn-outline-sm" onclick="toggleUser2FA(${u.id}, ${u.two_factor_enabled ? 0 : 1})">${u.two_factor_enabled ? 'Matikan 2FA' : 'Aktifkan 2FA'}</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-title"><span>Audit Trail Aktivitas Sistem (Terbaru)</span></div>
      <table>
        <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Modul</th><th>Detail</th></tr></thead>
        <tbody>
          ${logsRes.data.slice(0, 15).map((l) => `
            <tr><td>${esc(l.created_at)}</td><td><strong>${esc(l.username)}</strong> (${esc(l.role_code)})</td><td><span class="badge badge-blue">${esc(l.action)}</span></td><td>${esc(l.module)}</td><td>${esc(l.details)}</td></tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('set-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          hospital_name: document.getElementById('sf-name').value,
          address: document.getElementById('sf-addr').value,
          phone: document.getElementById('sf-phone').value,
          default_language: document.getElementById('sf-lang').value
        })
      });
      toast(res.message);
    } catch (err) { toast(err.message, true); }
  };
}

async function toggleUser2FA(userId, enable) {
  try {
    const res = await api(`/api/users/${userId}/security`, { method: 'PATCH', body: JSON.stringify({ twoFactorEnabled: Boolean(enable) }) });
    toast(res.message); loadModule('settings');
  } catch (err) { toast(err.message, true); }
}

async function previewFhir() {
  const res = await api('/api/standards/fhir-preview');
  document.getElementById('fhir-preview-box').textContent = JSON.stringify(res.data, null, 2);
}

async function downloadBackup() {
  const res = await fetch('/api/backup', { headers: { Authorization: `Bearer ${state.token}` } });
  if (!res.ok) return toast('Gagal mengunduh backup.', true);
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup_hms_bhumi_waras_${new Date().toISOString().slice(0, 10)}.sqlite`;
  a.click();
  toast('Backup database SQLite berhasil diunduh.');
}

// === BOOTSTRAP ===
(async function initApp() {
  setLanguage(state.lang);
  if (state.token) {
    try {
      const res = await api('/api/auth/me');
      state.user = res.user;
      enterAuthenticatedShell();
    } catch (_err) {
      localStorage.removeItem('bw_hms_token');
      state.token = '';
    }
  }
})();

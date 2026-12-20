// ================================================================
// MASTERNAB — MASTER DATA SYSTEM v2.1
// ================================================================
// PERUBAHAN v2.1:
//   ✅ Wajib login — tidak ada lagi mode "Guest / Registration"
//   ✅ Wajib punya permission 'setting' (FULL/WRITE/UPDATE/DELETE)
//   ✅ Tanpa login / tanpa akses / NONE → BLOKIR TOTAL halaman
//   ✅ Guard di setiap fungsi CRUD (defense in depth)
//   ✅ Flag ALLOW_BOOTSTRAP_MODE untuk setup awal sistem
// ================================================================

// ================================================================
// SUPABASE CONFIG
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================================================================
// ⚠️ BOOTSTRAP MODE
// ================================================================
// Set ke `true` HANYA pada saat setup pertama kali (belum ada admin).
// Setelah admin pertama dibuat, WAJIB set ke `false` dan reload.
// Saat `true`, halaman bisa dibuka tanpa login — TIDAK AMAN untuk produksi.
const ALLOW_BOOTSTRAP_MODE = false;

// ================================================================
// SESSION
// ================================================================
let currentSession = {};
try {
  const saved = localStorage.getItem('currentUser');
  if (saved) currentSession = JSON.parse(saved) || {};
} catch (e) { currentSession = {}; }

const isLoggedIn = !!(currentSession && currentSession.user_id);

// ================================================================
// ACCESS CONTROL — WAJIB LOGIN + PERMISSION 'setting'
// ================================================================
function getSettingAccess() {
  if (!isLoggedIn) return 'NONE';
  const perms = currentSession.permissions || [];
  const p = perms.find(p => p.menu === 'setting');
  return p ? String(p.access).toUpperCase() : 'NONE';
}

function checkAccess() {
  // Bootstrap mode → allow (hanya untuk setup awal!)
  if (ALLOW_BOOTSTRAP_MODE) {
    console.warn('⚠️ [MASTERNAB] BOOTSTRAP MODE ACTIVE — segera matikan setelah setup!');
    return { allowed: true, access: 'BOOTSTRAP', bootstrap: true };
  }

  // Belum login
  if (!isLoggedIn) {
    return { allowed: false, reason: 'not_logged_in' };
  }

  // Cek permission 'setting'
  const access = getSettingAccess();
  if (access === 'NONE') {
    return { allowed: false, reason: 'no_access', access };
  }

  return { allowed: true, access };
}

// ================================================================
// BLOCK PAGE
// ================================================================
function blockEntirePage(reason) {
  const isNotLogged = reason === 'not_logged_in';
  const title = isNotLogged ? '🔒 BELUM LOGIN' : '🚫 AKSES DITOLAK';
  const message = isNotLogged
    ? 'Anda harus login terlebih dahulu untuk mengakses halaman Setting & Master Data.'
    : 'Akun Anda tidak memiliki izin untuk mengakses halaman Setting & Master Data.';

  document.body.innerHTML = `
    <div style="
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
      background: linear-gradient(145deg, #0B1120, #0F172A);
      font-family: 'Inter', sans-serif; color: #E9EDF2; padding: 2rem;
    ">
      <div style="
        max-width: 560px; width: 100%; text-align: center; padding: 3rem 2.5rem;
        background: rgba(17, 24, 39, 0.9);
        border: 2px solid rgba(239, 68, 68, 0.5);
        border-radius: 24px;
        box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7);
      ">
        <div style="
          width: 100px; height: 100px; margin: 0 auto 1.5rem;
          border-radius: 50%; background: rgba(239, 68, 68, 0.15);
          border: 2px solid rgba(239, 68, 68, 0.4);
          display: flex; align-items: center; justify-content: center;
        ">
          <i class="fas ${isNotLogged ? 'fa-lock' : 'fa-ban'}" style="font-size: 3rem; color: #EF4444;"></i>
        </div>

        <h1 style="font-size: 1.8rem; margin-bottom: 0.8rem; color: #FCA5A5;">
          ${title}
        </h1>

        <p style="font-size: 1rem; color: #94A3B8; line-height: 1.6; margin-bottom: 0.5rem;">
          ${message}
        </p>

        ${isLoggedIn ? `
          <p style="font-size: 0.85rem; color: #64748B; margin-top: 1rem;">
            Login sebagai:
            <strong style="color: #FCD34D;">${escapeHtml(currentSession.username || '-')}</strong>
          </p>
        ` : ''}

        <p style="font-size: 0.85rem; color: #64748B; margin-top: 1rem;">
          Halaman ini hanya untuk <strong style="color: #93C5FD;">Administrator</strong>.
        </p>

        <div style="margin-top: 2rem; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
          ${isLoggedIn ? `
            <button onclick="window.location.href='Mainmenu.html'" style="
              padding: 11px 24px; border-radius: 40px;
              background: rgba(59, 130, 246, 0.2);
              border: 1px solid #3B82F6; color: #93C5FD;
              font-weight: 600; cursor: pointer; font-family: inherit;
              display: inline-flex; align-items: center; gap: 8px; font-size: 0.9rem;
            ">
              <i class="fas fa-arrow-left"></i> Kembali ke Menu Utama
            </button>
            <button onclick="window.handleLogout()" style="
              padding: 11px 24px; border-radius: 40px;
              background: rgba(239, 68, 68, 0.15);
              border: 1px solid #EF4444; color: #FCA5A5;
              font-weight: 600; cursor: pointer; font-family: inherit;
              display: inline-flex; align-items: center; gap: 8px; font-size: 0.9rem;
            ">
              <i class="fas fa-sign-out-alt"></i> Logout
            </button>
          ` : `
            <button onclick="window.location.href='index.html'" style="
              padding: 11px 28px; border-radius: 40px;
              background: linear-gradient(135deg, #2563EB, #1D4ED8);
              border: 1px solid #3B82F6; color: #FFFFFF;
              font-weight: 700; cursor: pointer; font-family: inherit;
              display: inline-flex; align-items: center; gap: 8px; font-size: 0.9rem;
              box-shadow: 0 8px 20px rgba(37, 99, 235, 0.35);
            ">
              <i class="fas fa-right-to-bracket"></i> Login Sekarang
            </button>
          `}
        </div>
      </div>
    </div>
  `;
}

// ================================================================
// STATE
// ================================================================
let employeeData = [];
let userData = [];
let roleData = [];
let userRoleData = [];
let rolePermissionData = [];

let accessResult = { allowed: false, reason: 'not_initialized' };

// ================================================================
// HELPERS
// ================================================================
function showLoading()  { const el = document.getElementById('loadingOverlay'); if (el) el.style.display = 'flex'; }
function hideLoading()  { const el = document.getElementById('loadingOverlay'); if (el) el.style.display = 'none'; }
function showMessage(text, type = 'success') {
  const c = document.getElementById('msgContainer');
  if (!c) return;
  c.innerHTML = `<div class="${type === 'success' ? 'msg-success' : 'msg-error'}">${text}</div>`;
  setTimeout(() => { c.innerHTML = ''; }, 5000);
}
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
                    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (isNaN(d)) return value;
  return d.toLocaleString('id-ID', { year:'numeric', month:'2-digit', day:'2-digit',
                                     hour:'2-digit', minute:'2-digit', second:'2-digit' });
}

// ================================================================
// ✅ GUARD — dipanggil di awal setiap fungsi CRUD
// ================================================================
function requireAccess() {
  if (!accessResult.allowed) {
    showMessage('🚫 Akses ditolak. Halaman ini hanya untuk Administrator.', 'error');
    return false;
  }
  return true;
}

// ================================================================
// TAB SYSTEM
// ================================================================
function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));
  const target = document.getElementById(tabId);
  if (target) target.classList.add('active-panel');
  document.querySelectorAll('#tabHeaders .tab-item').forEach(t => {
    t.classList.toggle('active', t.getAttribute('data-tab') === tabId);
  });
}

// ================================================================
// EMPLOYEE CRUD
// ================================================================
async function generateEmployeeId() {
  const { data } = await sb.from('master_employee').select('employee_id').order('employee_id', { ascending: false }).limit(1);
  if (!data || !data.length) return 'EMP-0001';
  const n = parseInt(String(data[0].employee_id).replace(/\D/g, ''), 10) || 0;
  return 'EMP-' + String(n + 1).padStart(4, '0');
}

async function loadEmployees() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_employee').select('*').order('employee_id', { ascending: true });
    if (error) throw error;
    employeeData = data || [];
    const tbody = document.getElementById('empTableBody');
    if (!tbody) return;
    if (employeeData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada data</td></tr>`;
    } else {
      tbody.innerHTML = employeeData.map(row => {
        const statusClass = row.status === 'Aktif' ? 'aktif' : 'tidak-aktif';
        return `<tr>
          <td><strong>${escapeHtml(row.employee_id)}</strong></td>
          <td>${escapeHtml(row.nama_lengkap)}</td>
          <td>${escapeHtml(row.email || '-')}</td>
          <td>${escapeHtml(row.no_telepon || '-')}</td>
          <td>${escapeHtml(row.department || '-')}</td>
          <td><span class="badge-status-table ${statusClass}">${escapeHtml(row.status)}</span></td>
          <td>${escapeHtml(row.created_by || 'SYSTEM')}</td>
          <td>${formatDate(row.created_date)}</td>
          <td>${formatDate(row.updated_date)}</td>
          <td>
            <button class="btn-success" onclick="editEmployee('${escapeHtml(row.employee_id)}')"><i class="fas fa-edit"></i></button>
            <button class="btn-danger" onclick="deleteEmployee('${escapeHtml(row.employee_id)}')"><i class="fas fa-trash"></i></button>
          </td>
        </tr>`;
      }).join('');
    }
    populateEmployeeDropdown();
  } catch (e) { showMessage('Gagal memuat employee: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function saveEmployee() {
  if (!requireAccess()) return;

  const id = document.getElementById('empId').value.trim();
  const nama = document.getElementById('empNama').value.trim();
  const email = document.getElementById('empEmail').value.trim() || null;
  const noTelp = document.getElementById('empNoTelp').value.trim() || null;
  const department = document.getElementById('empDepartment').value.trim() || null;
  const status = document.getElementById('empStatus').value;

  if (!nama) { showMessage('NAMA_LENGKAP wajib diisi!', 'error'); return; }
  showLoading();
  try {
    const createdBy = isLoggedIn ? (currentSession.username || 'SYSTEM') : 'BOOTSTRAP';
    if (id) {
      const { error } = await sb.from('master_employee').update({
        nama_lengkap: nama, email, no_telepon: noTelp, department, status
      }).eq('employee_id', id);
      if (error) throw error;
      showMessage('✅ Employee berhasil diperbarui!');
    } else {
      const newId = await generateEmployeeId();
      const { error } = await sb.from('master_employee').insert({
        employee_id: newId, nama_lengkap: nama, email, no_telepon: noTelp,
        department, status, created_by: createdBy
      });
      if (error) throw error;
      showMessage(`✅ Employee ${newId} ditambahkan!`);
    }
    resetEmployeeForm();
    await loadEmployees();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function deleteEmployee(id) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus Employee ${id}?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('master_employee').delete().eq('employee_id', id);
    if (error) throw error;
    showMessage('Employee dihapus.');
    resetEmployeeForm();
    await loadEmployees();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

function editEmployee(id) {
  if (!requireAccess()) return;
  const item = employeeData.find(x => x.employee_id === id);
  if (!item) return;
  document.getElementById('empId').value = item.employee_id || '';
  document.getElementById('empNama').value = item.nama_lengkap || '';
  document.getElementById('empEmail').value = item.email || '';
  document.getElementById('empNoTelp').value = item.no_telepon || '';
  document.getElementById('empDepartment').value = item.department || '';
  document.getElementById('empStatus').value = item.status || 'Aktif';
  document.getElementById('empCreatedBy').value = item.created_by || 'SYSTEM';
  document.getElementById('empCreatedDate').value = formatDate(item.created_date);
  document.getElementById('empUpdatedDate').value = formatDate(item.updated_date);
}

function resetEmployeeForm() {
  ['empId','empNama','empEmail','empNoTelp','empDepartment'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('empStatus').value = 'Aktif';
  document.getElementById('empCreatedBy').value = isLoggedIn ? (currentSession.username || 'SYSTEM') : 'SYSTEM';
  document.getElementById('empCreatedDate').value = '';
  document.getElementById('empUpdatedDate').value = '';
}

function populateEmployeeDropdown() {
  const select = document.getElementById('userEmployeeId');
  if (!select) return;
  select.innerHTML = '<option value="">Pilih Employee</option>';
  employeeData.forEach(item => {
    select.innerHTML += `<option value="${escapeHtml(item.employee_id)}">${escapeHtml(item.nama_lengkap)} (${escapeHtml(item.employee_id)})</option>`;
  });
}

// ================================================================
// USER CRUD
// ================================================================
async function generateUserId() {
  const { data } = await sb.from('master_user').select('user_id').order('user_id', { ascending: false }).limit(1);
  if (!data || !data.length) return 'USR-0001';
  const n = parseInt(String(data[0].user_id).replace(/\D/g, ''), 10) || 0;
  return 'USR-' + String(n + 1).padStart(4, '0');
}

async function loadUsers() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_user').select('*').order('user_id', { ascending: true });
    if (error) throw error;
    userData = data || [];
    const tbody = document.getElementById('userTableBody');
    if (!tbody) return;
    if (userData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada data</td></tr>`;
    } else {
      tbody.innerHTML = userData.map(row => {
        const statusClass = row.status === 'Aktif' ? 'aktif' : 'tidak-aktif';
        return `<tr>
          <td><strong>${escapeHtml(row.user_id)}</strong></td>
          <td>${escapeHtml(row.employee_id || '-')}</td>
          <td>${escapeHtml(row.username)}</td>
          <td>${row.password ? '••••••••' : ''}</td>
          <td>${formatDate(row.last_login)}</td>
          <td><span class="badge-status-table ${statusClass}">${escapeHtml(row.status)}</span></td>
          <td>
            <button class="btn-success" onclick="editUser('${escapeHtml(row.user_id)}')"><i class="fas fa-edit"></i></button>
            <button class="btn-danger" onclick="deleteUser('${escapeHtml(row.user_id)}')"><i class="fas fa-trash"></i></button>
          </td>
        </tr>`;
      }).join('');
    }
    populateUserDropdown();
  } catch (e) { showMessage('Gagal memuat user: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function saveUser() {
  if (!requireAccess()) return;

  const userId = document.getElementById('userUserId').value.trim();
  const employeeId = document.getElementById('userEmployeeId').value;
  const username = document.getElementById('userUsername').value.trim();
  const password = document.getElementById('userPassword').value.trim();
  const status = document.getElementById('userStatus').value;

  if (!employeeId) { showMessage('EMPLOYEE_ID wajib dipilih!', 'error'); return; }
  if (!username)   { showMessage('USERNAME wajib diisi!', 'error'); return; }
  if (!userId && !password) { showMessage('PASSWORD wajib diisi untuk user baru!', 'error'); return; }

  showLoading();
  try {
    if (userId) {
      const payload = { employee_id: employeeId, username, status };
      if (password) payload.password = password;
      const { error } = await sb.from('master_user').update(payload).eq('user_id', userId);
      if (error) throw error;
      showMessage('✅ User diperbarui!');
    } else {
      const newId = await generateUserId();
      const { error } = await sb.from('master_user').insert({
        user_id: newId, employee_id: employeeId, username, password, status
      });
      if (error) throw error;
      showMessage(`✅ User ${newId} ditambahkan!`);
    }
    resetUserForm();
    await loadUsers();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function deleteUser(id) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus User ${id}?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('master_user').delete().eq('user_id', id);
    if (error) throw error;
    showMessage('User dihapus.');
    resetUserForm();
    await loadUsers();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

function editUser(id) {
  if (!requireAccess()) return;
  const item = userData.find(x => x.user_id === id);
  if (!item) return;
  document.getElementById('userUserId').value = item.user_id || '';
  document.getElementById('userEmployeeId').value = item.employee_id || '';
  document.getElementById('userUsername').value = item.username || '';
  document.getElementById('userPassword').value = '';
  document.getElementById('userLastLogin').value = formatDate(item.last_login);
  document.getElementById('userStatus').value = item.status || 'Aktif';
}

function resetUserForm() {
  ['userUserId','userEmployeeId','userUsername','userPassword','userLastLogin'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('userStatus').value = 'Aktif';
}

function populateUserDropdown() {
  const select = document.getElementById('urUserId');
  if (!select) return;
  select.innerHTML = '<option value="">Pilih User</option>';
  userData.forEach(item => {
    select.innerHTML += `<option value="${escapeHtml(item.user_id)}">${escapeHtml(item.username)} (${escapeHtml(item.user_id)})</option>`;
  });
}

// ================================================================
// ROLE CRUD
// ================================================================
async function generateRoleId() {
  const { data, error } = await sb.from('master_role').select('role_id');
  if (error) throw error;

  const existingIds = new Set((data || []).map(row => String(row.role_id)));
  let maxId = 0;
  existingIds.forEach(roleId => {
    const match = roleId.match(/^ROLE-(\d+)$/i);
    if (match) maxId = Math.max(maxId, parseInt(match[1], 10));
  });

  let nextId = maxId + 1;
  let candidate = `ROLE-${String(nextId).padStart(2, '0')}`;
  while (existingIds.has(candidate)) {
    nextId += 1;
    candidate = `ROLE-${String(nextId).padStart(2, '0')}`;
  }
  return candidate;
}

async function loadRoles() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_role').select('*').order('role_id', { ascending: true });
    if (error) throw error;
    roleData = data || [];
    const tbody = document.getElementById('roleTableBody');
    if (!tbody) return;
    if (roleData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Belum ada data</td></tr>`;
    } else {
      tbody.innerHTML = roleData.map(row => `
        <tr>
          <td><strong>${escapeHtml(row.role_id)}</strong></td>
          <td>${escapeHtml(row.role_name)}</td>
          <td style="color:#94A3B8;">${escapeHtml(row.description || '-')}</td>
          <td>
            <button class="btn-success" onclick="editRole('${escapeHtml(row.role_id)}')"><i class="fas fa-edit"></i></button>
            <button class="btn-danger" onclick="deleteRole('${escapeHtml(row.role_id)}')"><i class="fas fa-trash"></i></button>
          </td>
        </tr>`).join('');
    }
    populateRoleDropdowns();
  } catch (e) { showMessage('Gagal memuat role: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function saveRole() {
  if (!requireAccess()) return;

  const id = document.getElementById('roleId').value.trim();
  const name = document.getElementById('roleName').value.trim();
  const desc = document.getElementById('roleDescription').value.trim() || null;

  if (!name) { showMessage('ROLE_NAME wajib diisi!', 'error'); return; }
  showLoading();
  try {
    if (id) {
      const { error } = await sb.from('master_role').update({ role_name: name, description: desc }).eq('role_id', id);
      if (error) throw error;
      showMessage('✅ Role diperbarui!');
    } else {
      let newId;
      for (let attempt = 0; attempt < 3; attempt++) {
        newId = await generateRoleId();
        const { error } = await sb.from('master_role').insert({ role_id: newId, role_name: name, description: desc });
        if (!error) break;
        const isRoleIdConflict = error.code === '23505' && /master_role_pkey/i.test(error.message || '');
        if (!isRoleIdConflict || attempt === 2) throw error;
      }
      showMessage(`✅ Role ${newId} ditambahkan!`);
    }
    resetRoleForm();
    await loadRoles();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function deleteRole(id) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus Role ${id}? Semua permission & user mapping untuk role ini juga akan terhapus.`)) return;
  showLoading();
  try {
    const { error } = await sb.from('master_role').delete().eq('role_id', id);
    if (error) throw error;
    showMessage('Role dihapus.');
    resetRoleForm();
    await loadRoles();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

function editRole(id) {
  if (!requireAccess()) return;
  const item = roleData.find(x => x.role_id === id);
  if (!item) return;
  document.getElementById('roleId').value = item.role_id || '';
  document.getElementById('roleName').value = item.role_name || '';
  document.getElementById('roleDescription').value = item.description || '';
}

function resetRoleForm() {
  document.getElementById('roleId').value = '';
  document.getElementById('roleName').value = '';
  document.getElementById('roleDescription').value = '';
}

function populateRoleDropdowns() {
  ['urRoleId','rpRole'].forEach(selId => {
    const select = document.getElementById(selId);
    if (!select) return;
    select.innerHTML = '<option value="">Pilih Role</option>';
    roleData.forEach(item => {
      select.innerHTML += `<option value="${escapeHtml(item.role_id)}">${escapeHtml(item.role_name)} (${escapeHtml(item.role_id)})</option>`;
    });
  });
}

// ================================================================
// USER ROLE CRUD
// ================================================================
async function loadUserRoles() {
  showLoading();
  try {
    const { data, error } = await sb.from('user_role').select(`
      user_id, role_id,
      master_user!inner(username),
      master_role!inner(role_name)
    `);
    if (error) throw error;
    userRoleData = data || [];
    const tbody = document.getElementById('urTableBody');
    if (!tbody) return;
    if (userRoleData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Belum ada data</td></tr>`;
    } else {
      tbody.innerHTML = userRoleData.map(row => `
        <tr>
          <td><strong>${escapeHtml(row.user_id)}</strong></td>
          <td>${escapeHtml(row.master_user?.username || '-')}</td>
          <td>${escapeHtml(row.role_id)}</td>
          <td>${escapeHtml(row.master_role?.role_name || '-')}</td>
          <td><button class="btn-danger" onclick="deleteUserRole('${escapeHtml(row.user_id)}','${escapeHtml(row.role_id)}')"><i class="fas fa-trash"></i></button></td>
        </tr>`).join('');
    }
  } catch (e) { showMessage('Gagal memuat user role: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function saveUserRole() {
  if (!requireAccess()) return;

  const userId = document.getElementById('urUserId').value;
  const roleId = document.getElementById('urRoleId').value;
  if (!userId || !roleId) { showMessage('Pilih User dan Role!', 'error'); return; }
  showLoading();
  try {
    const { error } = await sb.from('user_role').insert({ user_id: userId, role_id: roleId });
    if (error) throw error;
    showMessage('✅ User Role ditambahkan. Atur izin menu pada tab ROLE PERMISSION, lalu minta user logout dan login kembali.');
    resetUserRoleForm();
    await loadUserRoles();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function deleteUserRole(userId, roleId) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus mapping User-Role (${userId} ↔ ${roleId})?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('user_role').delete().eq('user_id', userId).eq('role_id', roleId);
    if (error) throw error;
    showMessage('User Role dihapus.');
    await loadUserRoles();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

function resetUserRoleForm() {
  document.getElementById('urUserId').value = '';
  document.getElementById('urRoleId').value = '';
}

// ================================================================
// ROLE PERMISSION CRUD
// ================================================================
async function loadRolePermissions() {
  showLoading();
  try {
    const { data, error } = await sb.from('role_permission').select('*, master_role(role_name)').order('id', { ascending: true });
    if (error) throw error;
    rolePermissionData = data || [];
    const tbody = document.getElementById('rpTableBody');
    if (!tbody) return;
    if (rolePermissionData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Belum ada data</td></tr>`;
    } else {
      tbody.innerHTML = rolePermissionData.map(row => `
        <tr>
          <td><strong>${escapeHtml(row.master_role?.role_name || row.role_id)}</strong><br><small style="color:#64748B;">${escapeHtml(row.role_id)}</small></td>
          <td><span class="badge-status-table">${escapeHtml(row.menu)}</span></td>
          <td><span class="badge-status-table aktif">${escapeHtml(row.access)}</span></td>
          <td><button class="btn-danger" onclick="deleteRolePermission('${escapeHtml(row.role_id)}','${escapeHtml(row.menu)}')"><i class="fas fa-trash"></i></button></td>
        </tr>`).join('');
    }
  } catch (e) { showMessage('Gagal memuat permission: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function saveRolePermission() {
  if (!requireAccess()) return;

  const roleId = document.getElementById('rpRole').value;
  const menu = document.getElementById('rpMenu').value;
  const access = document.getElementById('rpAccess').value;
  if (!roleId || !menu) { showMessage('Pilih Role dan Menu!', 'error'); return; }
  showLoading();
  try {
    const { error } = await sb.from('role_permission')
      .upsert({ role_id: roleId, menu, access }, { onConflict: 'role_id,menu' });
    if (error) throw error;
    showMessage('✅ Permission disimpan. User perlu logout lalu login kembali agar izin terbaru aktif.');
    resetRolePermissionForm();
    await loadRolePermissions();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

async function deleteRolePermission(roleId, menu) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus permission menu "${menu}"?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('role_permission').delete().eq('role_id', roleId).eq('menu', menu);
    if (error) throw error;
    showMessage('Permission dihapus.');
    await loadRolePermissions();
  } catch (e) { showMessage('Gagal: ' + escapeHtml(e.message), 'error'); }
  finally { hideLoading(); }
}

function resetRolePermissionForm() {
  document.getElementById('rpRole').value = '';
  document.getElementById('rpMenu').value = '';
  document.getElementById('rpAccess').value = 'READ';
}

// ================================================================
// LOGOUT
// ================================================================
function handleLogout() {
  if (!confirm('Keluar dari sistem?')) return;
  localStorage.removeItem('currentUser');
  localStorage.removeItem('userRole');
  window.location.href = 'index.html';
}

// ================================================================
// INIT
// ================================================================
window.addEventListener('DOMContentLoaded', () => {
  // 1. ✅ Cek akses TERLEBIH DAHULU
  accessResult = checkAccess();

  console.log('[MASTERNAB] Access check:', accessResult);

  // 2. Kalau TIDAK boleh → blokir halaman total & STOP
  if (!accessResult.allowed) {
    blockEntirePage(accessResult.reason);
    return;
  }

  // 3. Setup header
  const headerUser = document.getElementById('headerUserName');
  if (headerUser) {
    if (accessResult.bootstrap) {
      headerUser.textContent = '⚠️ Bootstrap Mode';
    } else {
      headerUser.textContent = currentSession.full_name || currentSession.username || 'Admin';
    }
  }

  // 4. Created by default
  const cb = document.getElementById('empCreatedBy');
  if (cb) cb.value = isLoggedIn ? (currentSession.username || 'SYSTEM') : 'BOOTSTRAP';

  // 5. Tombol Logout hanya tampil kalau login
  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) btnLogout.style.display = isLoggedIn ? 'inline-flex' : 'none';

  // 6. Banner khusus bootstrap mode
  if (accessResult.bootstrap) {
    const card = document.querySelector('.card-elegant');
    if (card) {
      const banner = document.createElement('div');
      banner.style.cssText = `
        background: linear-gradient(135deg, rgba(245,158,11,0.15), rgba(217,119,6,0.08));
        border: 1px solid rgba(245,158,11,0.45);
        border-radius: 14px; padding: 14px 20px; margin-bottom: 1rem;
        color: #FCD34D; font-size: 0.88rem; font-weight: 600;
        display: flex; align-items: center; gap: 12px;
      `;
      banner.innerHTML = `
        <i class="fas fa-exclamation-triangle" style="font-size:1.4rem; color:#F59E0B;"></i>
        <div>
          <strong>BOOTSTRAP MODE AKTIF</strong>
          <span style="font-weight:500; opacity:0.9; margin-left:8px;">
            Halaman ini bisa dibuka tanpa login. Setelah admin pertama dibuat,
            ubah <code style="background:#020617; padding:2px 6px; border-radius:4px;">ALLOW_BOOTSTRAP_MODE = false</code>
            di file MASTERNAB.js dan reload.
          </span>
        </div>
      `;
      card.parentElement.insertBefore(banner, card);
    }
  }

  // 7. Setup tab listeners
  document.querySelectorAll('#tabHeaders .tab-item').forEach(t => {
    t.addEventListener('click', () => switchTab(t.getAttribute('data-tab')));
  });

  // 8. Load semua data
  loadEmployees();
  loadUsers();
  loadRoles();
  loadUserRoles();
  loadRolePermissions();
});

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
window.saveEmployee = saveEmployee;
window.editEmployee = editEmployee;
window.deleteEmployee = deleteEmployee;
window.resetEmployeeForm = resetEmployeeForm;

window.saveUser = saveUser;
window.editUser = editUser;
window.deleteUser = deleteUser;
window.resetUserForm = resetUserForm;

window.saveRole = saveRole;
window.editRole = editRole;
window.deleteRole = deleteRole;
window.resetRoleForm = resetRoleForm;

window.saveUserRole = saveUserRole;
window.deleteUserRole = deleteUserRole;
window.resetUserRoleForm = resetUserRoleForm;

window.saveRolePermission = saveRolePermission;
window.deleteRolePermission = deleteRolePermission;
window.resetRolePermissionForm = resetRolePermissionForm;

window.switchTab = switchTab;
window.handleLogout = handleLogout;

// Expose untuk debugging
window.getSettingAccess = getSettingAccess;
window.checkAccess = checkAccess;
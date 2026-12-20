const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentSession = {};
let userAccessLevel = 'NONE';

function loadManagerQcSession() {
  try {
    const saved = localStorage.getItem('currentUser');
    if (saved) currentSession = JSON.parse(saved) || {};
  } catch (e) {
    currentSession = {};
  }

  if (!currentSession || !currentSession.user_id) {
    window.location.href = 'index.html';
    return;
  }

  const permission = (currentSession.permissions || [])
    .find(item => item.menu === 'manager_qc');
  userAccessLevel = permission ? String(permission.access).toUpperCase() : 'NONE';

  if (userAccessLevel === 'NONE') {
    document.body.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B1120;color:#E2E8F0;font-family:Inter,sans-serif;">
        <div style="max-width:520px;text-align:center;border:1px solid #EF4444;border-radius:20px;padding:2.5rem;background:#111827;">
          <i class="fas fa-ban" style="font-size:3rem;color:#EF4444;"></i>
          <h2 style="margin:1rem 0 .5rem;">Akses Ditolak</h2>
          <p style="color:#94A3B8;">Akun ini tidak memiliki izin membuka modul Manager QC.</p>
          <button onclick="location.href='Mainmenu.html'" style="margin-top:1.5rem;padding:.75rem 1.25rem;border-radius:10px;border:1px solid #3B82F6;background:#1D4ED8;color:white;cursor:pointer;">Kembali ke Menu Utama</button>
        </div>
      </div>`;
  }
}

function renderManagerQcUser() {
  const name = currentSession.full_name || currentSession.username || 'USER';
  const roles = (currentSession.roles || []).join(', ') || currentSession.role || 'Manager QC';
  const nameEl = document.getElementById('managerQcUserName');
  const roleEl = document.getElementById('managerQcUserRole');
  const avatarEl = document.getElementById('managerQcUserAvatar');
  if (nameEl) nameEl.textContent = name;
  if (roleEl) roleEl.textContent = roles + (userAccessLevel === 'READ' ? ' · READ-ONLY' : '');
  if (avatarEl) avatarEl.textContent = name.charAt(0).toUpperCase();
}

function switchManagerQcPanel(panelId) {
  document.querySelectorAll('.manager-qc-panel').forEach(panel => panel.classList.remove('active'));
  document.querySelectorAll('.manager-qc-tab').forEach(tab => tab.classList.remove('active'));
  const panel = document.getElementById(panelId);
  const tab = document.querySelector(`[data-manager-panel="${panelId}"]`);
  if (panel) panel.classList.add('active');
  if (tab) tab.classList.add('active');
  if (panelId === 'managerQcApprovalPanel' && typeof window.loadManagerQcApprovalQueue === 'function') {
    window.loadManagerQcApprovalQueue();
  }
}

window.onload = function () {
  loadManagerQcSession();
  renderManagerQcUser();
};

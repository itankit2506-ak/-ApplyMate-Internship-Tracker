const STORAGE_KEY = 'applymate.applications.v1';
const $ = (id) => document.getElementById(id);
const dialog = $('applicationDialog');
let applications = loadApplications();
let toastTimer;

function loadApplications() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch (error) { console.error('Could not read saved applications:', error); return []; }
}
function saveApplications() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(applications)); }
  catch (error) { showToast('Could not save data in this browser.'); console.error(error); }
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
}
function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
}
function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function showToast(message) {
  const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function updateStats() {
  const progress = applications.filter(a => ['Applied','Screening','Interview'].includes(a.status)).length;
  const offers = applications.filter(a => a.status === 'Offer').length;
  const due = applications.filter(a => a.followDate && a.followDate <= todayISO() && !['Offer','Rejected'].includes(a.status)).length;
  $('totalCount').textContent = applications.length;
  $('progressCount').textContent = progress;
  $('offerCount').textContent = offers;
  $('followCount').textContent = due;
}
function getVisibleApplications() {
  const query = $('searchInput').value.trim().toLowerCase();
  const status = $('statusFilter').value;
  const sort = $('sortSelect').value;
  const result = applications.filter(a => {
    const matchesQuery = `${a.company} ${a.role} ${a.notes || ''}`.toLowerCase().includes(query);
    return matchesQuery && (status === 'All' || a.status === status);
  });
  result.sort((a,b) => sort === 'oldest' ? a.appliedDate.localeCompare(b.appliedDate) : sort === 'company' ? a.company.localeCompare(b.company) : b.appliedDate.localeCompare(a.appliedDate));
  return result;
}
function render() {
  updateStats();
  const visible = getVisibleApplications();
  const rows = $('applicationRows');
  rows.innerHTML = visible.map(a => {
    const initial = escapeHTML((a.company || '?').trim().charAt(0).toUpperCase());
    const due = a.followDate && a.followDate <= todayISO() && !['Offer','Rejected'].includes(a.status);
    return `<tr>
      <td><div class="company-cell"><div class="company-logo">${initial}</div><div class="company-info"><strong>${escapeHTML(a.company)}</strong><small>${escapeHTML(a.role)}</small></div></div></td>
      <td><span class="type-pill">${escapeHTML(a.type)}</span></td>
      <td>${formatDate(a.appliedDate)}</td>
      <td><span class="status-pill status-${escapeHTML(a.status)}">${escapeHTML(a.status)}</span></td>
      <td class="${due ? 'follow-due' : ''}">${formatDate(a.followDate)}</td>
      <td><div class="row-actions"><button title="Edit application" aria-label="Edit ${escapeHTML(a.company)}" data-action="edit" data-id="${a.id}">✎</button><button title="Delete application" aria-label="Delete ${escapeHTML(a.company)}" data-action="delete" data-id="${a.id}">⌫</button>${a.jobLink ? `<button title="Open application link" aria-label="Open application link" data-action="link" data-id="${a.id}">↗</button>` : ''}</div></td>
    </tr>`;
  }).join('');
  $('emptyState').style.display = visible.length ? 'none' : 'block';
  $('resultCount').textContent = `Showing ${visible.length} of ${applications.length} application${applications.length === 1 ? '' : 's'}`;
}
function openAddDialog(application = null) {
  $('applicationForm').reset();
  $('editId').value = application?.id || '';
  $('dialogTitle').textContent = application ? 'Edit application' : 'Add application';
  $('company').value = application?.company || '';
  $('role').value = application?.role || '';
  $('type').value = application?.type || 'Internship';
  $('status').value = application?.status || 'Interested';
  $('appliedDate').value = application?.appliedDate || todayISO();
  $('followDate').value = application?.followDate || '';
  $('jobLink').value = application?.jobLink || '';
  $('notes').value = application?.notes || '';
  dialog.showModal();
  $('company').focus();
}
function closeDialog() { dialog.close(); }
function handleSubmit(event) {
  event.preventDefault();
  const editId = $('editId').value;
  const data = {
    id: editId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    company: $('company').value.trim(), role: $('role').value.trim(), type: $('type').value,
    status: $('status').value, appliedDate: $('appliedDate').value, followDate: $('followDate').value,
    jobLink: $('jobLink').value.trim(), notes: $('notes').value.trim()
  };
  if (!data.company || !data.role || !data.appliedDate) { showToast('Please complete the required fields.'); return; }
  if (data.jobLink && !/^https?:\/\//i.test(data.jobLink)) { showToast('Please enter a valid link starting with http:// or https://'); return; }
  if (editId) applications = applications.map(a => a.id === editId ? data : a);
  else applications.unshift(data);
  saveApplications(); render(); closeDialog(); showToast(editId ? 'Application updated.' : 'Application added.');
}
function handleRowAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const item = applications.find(a => a.id === button.dataset.id);
  if (!item) return;
  if (button.dataset.action === 'edit') openAddDialog(item);
  if (button.dataset.action === 'delete') {
    if (confirm(`Delete the application for ${item.company}?`)) {
      applications = applications.filter(a => a.id !== item.id); saveApplications(); render(); showToast('Application deleted.');
    }
  }
  if (button.dataset.action === 'link' && item.jobLink) window.open(item.jobLink, '_blank', 'noopener,noreferrer');
}
function exportCSV() {
  if (!applications.length) { showToast('There are no applications to export yet.'); return; }
  const headers = ['Company','Role','Type','Status','Date Applied','Next Follow-up','Application Link','Notes'];
  const rows = applications.map(a => [a.company,a.role,a.type,a.status,a.appliedDate,a.followDate,a.jobLink,a.notes]);
  const csv = [headers,...rows].map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = 'applymate-applications.csv'; link.click(); URL.revokeObjectURL(url);
  showToast('Your CSV export is ready.');
}
$('openAdd').addEventListener('click', () => openAddDialog());
$('emptyAdd').addEventListener('click', () => openAddDialog());
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('applicationForm').addEventListener('submit', handleSubmit);
$('applicationRows').addEventListener('click', handleRowAction);
['searchInput','statusFilter','sortSelect'].forEach(id => $(id).addEventListener(id === 'searchInput' ? 'input' : 'change', render));
$('exportBtn').addEventListener('click', exportCSV);
$('themeToggle').addEventListener('click', () => { document.body.classList.toggle('dark'); localStorage.setItem('applymate.dark', document.body.classList.contains('dark') ? '1' : '0'); });
if (localStorage.getItem('applymate.dark') === '1') document.body.classList.add('dark');
render();

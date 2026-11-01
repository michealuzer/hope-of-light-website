const loginPanel = document.querySelector('#login-panel');
const loginForm = document.querySelector('#login-form');
const loginStatus = document.querySelector('#login-status');
const tokenInput = document.querySelector('#admin-token');
const workspace = document.querySelector('#workspace');
const logout = document.querySelector('#logout');
const campaignForm = document.querySelector('#campaign-form');
const formStatus = document.querySelector('#form-status');
const campaignList = document.querySelector('#campaign-list');
const donationList = document.querySelector('#donation-list');
const sourceList = document.querySelector('#source-list');
let token = sessionStorage.getItem('hopeAdminToken') || '';
let campaigns = [];

const fields = {
  id: document.querySelector('#campaign-id'), title: document.querySelector('#title'), slug: document.querySelector('#slug'),
  summary: document.querySelector('#summary'), description: document.querySelector('#description'), goal: document.querySelector('#goal'),
  status: document.querySelector('#status'), imageUrl: document.querySelector('#image-url'), featured: document.querySelector('#featured'),
  sortOrder: document.querySelector('#sort-order'),
};

const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
})[character]);
const money = (cents, currency = 'usd') => new Intl.NumberFormat('en-US', { style:'currency', currency:currency.toUpperCase() }).format(cents / 100);

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}`, ...options.headers } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

function setStatus(element, message = '', type = '') {
  element.textContent = message;
  element.className = `status ${type}`;
}

function resetForm() {
  campaignForm.reset(); fields.id.value = ''; fields.goal.value = '0'; fields.sortOrder.value = '0';
  document.querySelector('#editor-title').textContent = 'New campaign';
  document.querySelector('#save-campaign').textContent = 'Create campaign'; setStatus(formStatus);
}

function renderCampaigns() {
  document.querySelector('#campaign-count').textContent = String(campaigns.length);
  document.querySelector('#raised-total').textContent = money(campaigns.reduce((sum, campaign) => sum + campaign.raisedCents, 0));
  if (!campaigns.length) { campaignList.innerHTML = '<p>No campaigns yet. Create the first one.</p>'; return; }
  campaignList.innerHTML = campaigns.map((campaign) => `<article class="campaign-item">
    <div class="campaign-item-top"><div><h3>${escapeHtml(campaign.title)}</h3><p>/${escapeHtml(campaign.slug)}</p></div><span class="badge ${campaign.status}">${campaign.status}</span></div>
    <p>${escapeHtml(campaign.summary)}</p>
    <footer><span>${money(campaign.raisedCents, campaign.currency)} · ${campaign.donationCount} gifts</span>
      <div class="campaign-actions"><button type="button" data-edit="${campaign.id}">Edit</button>${campaign.status !== 'archived' ? `<button class="archive" type="button" data-archive="${campaign.id}">Archive</button>` : ''}</div>
    </footer></article>`).join('');
  campaignList.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => editCampaign(button.dataset.edit)));
  campaignList.querySelectorAll('[data-archive]').forEach((button) => button.addEventListener('click', () => archiveCampaign(button.dataset.archive)));
}

function renderDonations(donations) {
  donationList.innerHTML = donations.length ? donations.map((donation) => `<tr><td>${new Date(donation.created_at).toLocaleDateString()}</td><td>${escapeHtml(donation.source_display)}</td><td>${escapeHtml(donation.campaign_title || 'General support')}</td><td>${escapeHtml(donation.donor_name || donation.donor_email || 'Anonymous')}</td><td>${money(donation.amount_cents, donation.currency)}</td></tr>`).join('') : '<tr><td colspan="5">No verified donations recorded yet.</td></tr>';
}

function renderSources(sources) {
  if (!sources.length) {
    sourceList.innerHTML = '<p class="source-empty">No Stripe Payment Links detected yet. Select “Find Stripe links” or wait for the first link payment.</p>';
    return;
  }
  sourceList.innerHTML = sources.map((source) => `<article class="source-item" data-source="${escapeHtml(source.id)}">
    <div class="source-item-meta"><strong>${escapeHtml(source.label)}</strong><code>${escapeHtml(source.id)}</code><span>${money(source.raised_cents, source.currency)} · ${source.donation_count} gifts${source.url ? ` · <a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">Open link ↗</a>` : ''}</span></div>
    <label>Friendly name<input class="source-label" maxlength="120" value="${escapeHtml(source.label)}" /></label>
    <label>Credit to campaign<select class="source-campaign"><option value="">No campaign / standalone link</option>${campaigns.map((campaign) => `<option value="${campaign.id}"${campaign.id === source.campaign_id ? ' selected' : ''}>${escapeHtml(campaign.title)}</option>`).join('')}</select></label>
    <button class="save-source" type="button">Save</button>
  </article>`).join('');
  sourceList.querySelectorAll('.save-source').forEach((button) => button.addEventListener('click', async () => {
    const item = button.closest('.source-item');
    button.disabled = true; button.textContent = 'Saving…';
    try {
      await api(`/api/admin/sources/${item.dataset.source}`, { method:'PATCH', body:JSON.stringify({
        label:item.querySelector('.source-label').value,
        campaignId:item.querySelector('.source-campaign').value || null,
      }) });
      await loadData();
    } catch (error) { window.alert(error.message); button.disabled = false; button.textContent = 'Save'; }
  }));
}

async function loadData() {
  const [campaignResult, donationResult, sourceResult] = await Promise.all([
    api('/api/admin/campaigns'), api('/api/admin/donations'), api('/api/admin/sources'),
  ]);
  campaigns = campaignResult.campaigns; renderCampaigns(); renderDonations(donationResult.donations); renderSources(sourceResult.sources);
}

async function unlock() {
  try {
    await loadData(); sessionStorage.setItem('hopeAdminToken', token); loginPanel.hidden = true; workspace.hidden = false; logout.hidden = false; setStatus(loginStatus);
  } catch (error) { token = ''; sessionStorage.removeItem('hopeAdminToken'); setStatus(loginStatus, error.message, 'error'); }
}

function editCampaign(id) {
  const campaign = campaigns.find((item) => item.id === id); if (!campaign) return;
  fields.id.value = campaign.id; fields.title.value = campaign.title; fields.slug.value = campaign.slug;
  fields.summary.value = campaign.summary; fields.description.value = campaign.description; fields.goal.value = String(campaign.goalCents / 100);
  fields.status.value = campaign.status; fields.imageUrl.value = campaign.imageUrl || ''; fields.featured.checked = campaign.featured;
  fields.sortOrder.value = String(campaign.sortOrder); document.querySelector('#editor-title').textContent = 'Edit campaign';
  document.querySelector('#save-campaign').textContent = 'Save changes'; window.scrollTo({ top:0, behavior:'smooth' });
}

async function archiveCampaign(id) {
  if (!window.confirm('Archive this campaign? Its donation history will be kept.')) return;
  try { await api(`/api/admin/campaigns/${id}`, { method:'DELETE' }); await loadData(); if (fields.id.value === id) resetForm(); }
  catch (error) { window.alert(error.message); }
}

loginForm.addEventListener('submit', (event) => { event.preventDefault(); token = tokenInput.value.trim(); setStatus(loginStatus, 'Checking access…'); unlock(); });
logout.addEventListener('click', () => { token = ''; sessionStorage.removeItem('hopeAdminToken'); workspace.hidden = true; loginPanel.hidden = false; logout.hidden = true; tokenInput.value = ''; });
document.querySelector('#reset-form').addEventListener('click', resetForm);
document.querySelector('#refresh').addEventListener('click', () => loadData().catch((error) => window.alert(error.message)));
document.querySelector('#sync-sources').addEventListener('click', async (event) => {
  const button = event.currentTarget; button.disabled = true; button.textContent = 'Finding…';
  try { await api('/api/admin/sources/sync', { method:'POST', body:'{}' }); await loadData(); }
  catch (error) { window.alert(error.message); }
  finally { button.disabled = false; button.textContent = 'Find Stripe links'; }
});

campaignForm.addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus(formStatus, 'Saving…');
  const payload = { title:fields.title.value, slug:fields.slug.value || undefined, summary:fields.summary.value,
    description:fields.description.value, goalCents:Math.round(Number(fields.goal.value) * 100), currency:'usd',
    imageUrl:fields.imageUrl.value || null, status:fields.status.value, featured:fields.featured.checked,
    sortOrder:Number(fields.sortOrder.value) || 0 };
  try {
    const id = fields.id.value; await api(id ? `/api/admin/campaigns/${id}` : '/api/admin/campaigns', { method:id ? 'PATCH' : 'POST', body:JSON.stringify(payload) });
    resetForm(); await loadData(); setStatus(formStatus, 'Campaign saved.', 'success');
  } catch (error) { setStatus(formStatus, error.message, 'error'); }
});

if (token) unlock();

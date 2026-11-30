const CAMPAIGN_SLUG = document.body.dataset.campaignSlug;
const CAMPAIGN_TITLE = document.body.dataset.campaignTitle;
if (!CAMPAIGN_SLUG || !CAMPAIGN_TITLE) throw new Error('Campaign configuration is missing.');
const CAMPAIGN_PATH = `/fundraiser/${CAMPAIGN_SLUG}/`;
const money = (cents, currency = 'usd') => new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: 0 }).format(cents / 100);
const raisedAmount = document.querySelector('#raised-amount');
const goalAmount = document.querySelector('#goal-amount');
const donationCount = document.querySelector('#donation-count');
const dialogCount = document.querySelector('#dialog-count');
const progressTrack = document.querySelector('.progress-track');
const progressFill = document.querySelector('#progress-fill');
const donorsDialog = document.querySelector('#donors-dialog');
const shareDialog = document.querySelector('#share-dialog');
const recentDonors = document.querySelector('#recent-donors');
const mobileDonors = document.querySelector('#mobile-donors');
const dialogDonors = document.querySelector('#dialog-donors');

function relativeTime(value) {
  const elapsed = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.floor(elapsed / 60000));
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function donorRow(donation) {
  const row = document.createElement('article');
  row.className = 'donor-row';
  const initial = document.createElement('span');
  initial.className = 'donor-initial';
  initial.setAttribute('aria-hidden', 'true');
  initial.textContent = donation.name === 'Anonymous' ? 'A' : donation.name.charAt(0).toUpperCase();
  const identity = document.createElement('p');
  const name = document.createElement('strong');
  name.textContent = donation.name;
  const time = document.createElement('time');
  time.dateTime = donation.createdAt;
  time.textContent = relativeTime(donation.createdAt);
  identity.append(name, time);
  const amount = document.createElement('strong');
  amount.textContent = money(donation.amountCents, donation.currency);
  row.append(initial, identity, amount);
  return row;
}

function renderDonors(container, donations, limit) {
  const visible = limit ? donations.slice(0, limit) : donations;
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-donors';
    empty.textContent = 'Be the first to donate.';
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...visible.map(donorRow));
}

async function loadDonors(sort = 'recent') {
  const response = await fetch(`/api/campaigns/${CAMPAIGN_SLUG}/donations?sort=${sort}&limit=50`);
  const result = await response.json();
  if (!response.ok || !Array.isArray(result.donations)) throw new Error(result.error || 'Donations could not be loaded.');
  if (sort === 'recent') {
    renderDonors(recentDonors, result.donations, 4);
    renderDonors(mobileDonors, result.donations, 4);
  }
  renderDonors(dialogDonors, result.donations);
}

async function loadCampaign() {
  try {
    const response = await fetch(`/api/campaigns/${CAMPAIGN_SLUG}`);
    const result = await response.json();
    if (!response.ok || !result.campaign) throw new Error(result.error || 'The fundraiser could not be loaded.');
    const campaign = result.campaign;
    const raised = Number(campaign.raisedCents) || 0;
    const goal = Number(campaign.goalCents) || 0;
    const count = Number(campaign.donationCount) || 0;
    const percent = goal > 0 ? Math.min(100, raised / goal * 100) : 0;
    raisedAmount.textContent = `${money(raised, campaign.currency)} raised`;
    goalAmount.textContent = goal > 0 ? `${money(goal, campaign.currency)} goal` : 'open goal';
    donationCount.textContent = `${count.toLocaleString()} donation${count === 1 ? '' : 's'}`;
    dialogCount.textContent = count.toLocaleString();
    progressFill.style.transform = `scaleX(${percent / 100})`;
    progressTrack.setAttribute('aria-valuemax', String(goal));
    progressTrack.setAttribute('aria-valuenow', String(Math.min(raised, goal)));
    progressTrack.setAttribute('aria-valuetext', `${money(raised, campaign.currency)} raised toward the ${money(goal, campaign.currency)} goal`);
    document.querySelector('#campaign-created').textContent = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(campaign.createdAt));
    await loadDonors('recent');
  } catch (error) {
    recentDonors.innerHTML = '<p class="empty-donors">Donation activity is temporarily unavailable.</p>';
    mobileDonors.innerHTML = '<p class="empty-donors">Donation activity is temporarily unavailable.</p>';
  }
}

async function openDonors(sort = 'recent') {
  if (!donorsDialog.open) donorsDialog.showModal();
  document.querySelectorAll('[data-donor-tab]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.donorTab === sort)));
  dialogDonors.innerHTML = '<p class="empty-donors">Loading donations…</p>';
  try { await loadDonors(sort); }
  catch { dialogDonors.innerHTML = '<p class="empty-donors">Donations could not be loaded. Please try again.</p>'; }
}

document.querySelectorAll('[data-open-donors]').forEach((button) => button.addEventListener('click', () => openDonors('recent')));
document.querySelectorAll('[data-open-top]').forEach((button) => button.addEventListener('click', () => openDonors('top')));
document.querySelectorAll('[data-donor-tab]').forEach((tab) => tab.addEventListener('click', () => openDonors(tab.dataset.donorTab)));
document.querySelector('[data-close-dialog]')?.addEventListener('click', () => donorsDialog.close());
donorsDialog?.addEventListener('click', (event) => { if (event.target === donorsDialog) donorsDialog.close(); });

const shareUrl = new URL(CAMPAIGN_PATH, window.location.origin).href;
const shareText = `Please support ${CAMPAIGN_TITLE}. Every donation or share can make a meaningful difference.`;
document.querySelectorAll('[data-whatsapp]').forEach((link) => { link.href = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`; });
document.querySelectorAll('[data-facebook]').forEach((link) => { link.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`; });
document.querySelectorAll('[data-email]').forEach((link) => { link.href = `mailto:?subject=${encodeURIComponent(CAMPAIGN_TITLE)}&body=${encodeURIComponent(`${shareText}\n\n${shareUrl}`)}`; });

async function shareFundraiser() {
  if (navigator.share && window.matchMedia('(max-width: 819px)').matches) {
    try { await navigator.share({ title: CAMPAIGN_TITLE, text: shareText, url: shareUrl }); } catch (error) { if (error?.name !== 'AbortError') shareDialog.showModal(); }
  } else shareDialog.showModal();
}
document.querySelectorAll('[data-share]').forEach((button) => button.addEventListener('click', shareFundraiser));
document.querySelector('[data-close-share]')?.addEventListener('click', () => shareDialog.close());
shareDialog?.addEventListener('click', (event) => { if (event.target === shareDialog) shareDialog.close(); });
document.querySelector('[data-copy-link]')?.addEventListener('click', async () => {
  const statuses = document.querySelectorAll('[data-share-status]');
  try { await navigator.clipboard.writeText(shareUrl); statuses.forEach((status) => { status.textContent = 'Fundraiser link copied.'; }); }
  catch { statuses.forEach((status) => { status.textContent = shareUrl; }); }
});

document.querySelector('#year').textContent = new Date().getFullYear();
loadCampaign();

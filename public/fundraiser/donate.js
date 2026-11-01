const CAMPAIGN_SLUG = 'desperate-call-for-hope';
const DONATE_PATH = `/fundraiser/${CAMPAIGN_SLUG}/donate/`;
const form = document.querySelector('#donation-form');
const fieldset = document.querySelector('#donation-fieldset');
const amountInput = document.querySelector('#donation-amount');
const publicName = document.querySelector('#public-name');
const showName = document.querySelector('#show-name');
const total = document.querySelector('#donation-total');
const grandTotal = document.querySelector('#grand-total');
const status = document.querySelector('#donation-status');
const submitButton = form.querySelector('button[type="submit"]');
const preciseMoney = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

function amountValue() { return Number(amountInput.value); }
function updateAmount() {
  const amount = amountValue();
  const formatted = Number.isFinite(amount) && amount >= 0 ? preciseMoney(amount) : '$0.00';
  total.textContent = formatted;
  grandTotal.textContent = formatted;
  document.querySelectorAll('[data-amount]').forEach((button) => button.classList.toggle('is-selected', Number(button.dataset.amount) === amount));
}

document.querySelectorAll('[data-amount]').forEach((button) => button.addEventListener('click', () => {
  amountInput.value = button.dataset.amount;
  updateAmount();
  amountInput.focus();
  amountInput.select();
}));
amountInput.addEventListener('input', updateAmount);

async function loadCampaign() {
  try {
    const response = await fetch(`/api/campaigns/${CAMPAIGN_SLUG}`);
    const result = await response.json();
    if (!response.ok || !result.campaign) throw new Error(result.error || 'The fundraiser could not be loaded.');
    const { raisedCents, goalCents, currency } = result.campaign;
    const percent = goalCents > 0 ? Math.min(100, raisedCents / goalCents * 100) : 0;
    document.querySelector('#mini-progress-fill').style.transform = `scaleY(${percent / 100})`;
    const remaining = Math.max(0, goalCents - raisedCents);
    const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: 0 });
    document.querySelector('#remaining-copy').textContent = remaining > 0 ? `${money.format(remaining / 100)} to go toward the ${money.format(goalCents / 100)} goal.` : 'This fundraiser has reached its goal. Additional support is still welcome.';
    fieldset.disabled = false;
    status.textContent = 'This fundraiser is active and accepting donations.';
    const resultStatus = new URLSearchParams(window.location.search).get('donation');
    if (resultStatus === 'success') { status.textContent = 'Thank you. Your donation was submitted securely through Stripe.'; status.className = 'form-status success'; }
    if (resultStatus === 'cancelled') status.textContent = 'Checkout was cancelled. No payment was made.';
  } catch (error) {
    status.textContent = `${error instanceof Error ? error.message : 'The fundraiser could not be loaded.'} Refresh this page to try again.`;
    status.className = 'form-status error';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.className = 'form-status';
  const amount = Math.round(amountValue() * 100);
  const name = publicName.value.trim();
  if (!Number.isSafeInteger(amount) || amount < 500 || amount > 1_000_000) { status.textContent = 'Enter an amount between $5 and $10,000 USD.'; status.classList.add('error'); amountInput.focus(); return; }
  if (showName.checked && !name) { status.textContent = 'Enter the name you want displayed, or leave public display unchecked.'; status.classList.add('error'); publicName.focus(); return; }
  submitButton.disabled = true;
  status.textContent = 'Opening secure Stripe checkout…';
  try {
    const response = await fetch('/api/create-checkout-session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount, campaignSlug: CAMPAIGN_SLUG, returnPath: DONATE_PATH, publicName: name, showName: showName.checked }) });
    const result = await response.json();
    if (!response.ok || !result.url) throw new Error(result.error || 'Checkout could not be started.');
    window.location.assign(result.url);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Checkout could not be started. Please try again.';
    status.classList.add('error');
    submitButton.disabled = false;
  }
});

updateAmount();
loadCampaign();

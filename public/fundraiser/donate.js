const CAMPAIGN_SLUG = document.body.dataset.campaignSlug;
if (!CAMPAIGN_SLUG) throw new Error('Campaign configuration is missing.');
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
const submitLabel = submitButton.querySelector('span');
const paymentInputs = form.querySelectorAll('input[name="paymentMethod"]');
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

function selectedPaymentMethod() {
  return form.querySelector('input[name="paymentMethod"]:checked')?.value ?? 'stripe';
}

function updatePaymentMethod() {
  const method = selectedPaymentMethod();
  document.querySelectorAll('.payment-method').forEach((option) => {
    option.classList.toggle('is-selected', option.querySelector('input')?.checked === true);
  });
  submitLabel.textContent = method === 'paypal' ? 'Continue with PayPal' : 'Continue with card';
}

paymentInputs.forEach((input) => input.addEventListener('change', updatePaymentMethod));

async function loadPaymentOptions() {
  const paypalOption = form.querySelector('[data-payment-provider="paypal"]');
  const paypalInput = paypalOption?.querySelector('input');
  if (!paypalOption || !paypalInput) return;
  try {
    const response = await fetch('/api/payment-options');
    const options = await response.json();
    if (response.ok && options.paypal === true) {
      paypalInput.disabled = false;
      paypalOption.hidden = false;
    }
  } catch {
    // Card checkout remains available when provider availability cannot be checked.
  }
}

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
    status.textContent = 'This fundraiser is active and accepting secure online donations.';
    const params = new URLSearchParams(window.location.search);
    const resultStatus = params.get('donation');
    if (resultStatus === 'success') { status.textContent = 'Thank you. Your donation was submitted securely through Stripe.'; status.className = 'form-status success'; }
    if (resultStatus === 'cancelled') status.textContent = 'Checkout was cancelled. No payment was made.';
    if (params.get('paypal') === 'cancelled') status.textContent = 'PayPal checkout was cancelled. No payment was made.';
    return true;
  } catch (error) {
    status.textContent = `${error instanceof Error ? error.message : 'The fundraiser could not be loaded.'} Refresh this page to try again.`;
    status.className = 'form-status error';
    return false;
  }
}

function donationPayload() {
  status.className = 'form-status';
  const amount = Math.round(amountValue() * 100);
  const name = publicName.value.trim();
  if (!Number.isSafeInteger(amount) || amount < 500 || amount > 1_000_000) { status.textContent = 'Enter an amount between $5 and $10,000 USD.'; status.classList.add('error'); amountInput.focus(); return null; }
  if (showName.checked && !name) { status.textContent = 'Enter the name you want displayed, or leave public display unchecked.'; status.classList.add('error'); publicName.focus(); return null; }
  return { amount, campaignSlug: CAMPAIGN_SLUG, returnPath: DONATE_PATH, publicName: name, showName: showName.checked };
}

async function openStripeCheckout() {
  const payload = donationPayload();
  if (!payload) return;
  submitButton.disabled = true;
  fieldset.disabled = true;
  status.textContent = 'Opening secure checkout…';
  try {
    const response = await fetch('/api/create-checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || !result.url) throw new Error(result.error || 'Checkout could not be started.');
    window.location.assign(result.url);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Secure checkout could not be started. Please try again.';
    status.classList.add('error');
    submitButton.disabled = false;
    fieldset.disabled = false;
  }
}

async function openPayPalCheckout() {
  const payload = donationPayload();
  if (!payload) return;
  submitButton.disabled = true;
  fieldset.disabled = true;
  status.textContent = 'Opening PayPal…';
  try {
    const response = await fetch('/api/create-paypal-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || !result.url) throw new Error(result.error || 'PayPal checkout could not be started.');
    window.location.assign(result.url);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'PayPal checkout could not be started. Please try again.';
    status.classList.add('error');
    submitButton.disabled = false;
    fieldset.disabled = false;
  }
}

async function completePayPalReturn() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('paypal') !== 'approved') return;
  const orderId = params.get('token');
  if (!orderId) {
    status.textContent = 'PayPal returned without an order reference. No donation could be confirmed.';
    status.className = 'form-status error';
    return;
  }
  fieldset.disabled = true;
  status.textContent = 'Confirming your PayPal donation…';
  try {
    const response = await fetch('/api/capture-paypal-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    });
    const result = await response.json();
    if (!response.ok || !result.completed) throw new Error(result.error || 'PayPal could not confirm this donation.');
    status.textContent = 'Thank you. Your donation was completed securely through PayPal.';
    status.className = 'form-status success';
    const cleanUrl = new URL(window.location.href);
    ['paypal', 'token', 'PayerID'].forEach((name) => cleanUrl.searchParams.delete(name));
    window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'PayPal could not confirm this donation. Please contact us before trying again.';
    status.className = 'form-status error';
    fieldset.disabled = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (selectedPaymentMethod() === 'paypal') await openPayPalCheckout();
  else await openStripeCheckout();
});

updateAmount();
updatePaymentMethod();
loadPaymentOptions();
loadCampaign().then((loaded) => loaded && completePayPalReturn());

const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('#site-nav');

if (toggle && nav) {
  const closeMenu = () => {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  };

  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeMenu();
      toggle.focus();
    }
  });
}

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const pageParams = new URLSearchParams(window.location.search);
if (pageParams.get('campaign') === 'desperate-call-for-hope') {
  const fundraiserUrl = new URL('/fundraiser/desperate-call-for-hope/', window.location.origin);
  if (pageParams.get('donation')) fundraiserUrl.searchParams.set('donation', pageParams.get('donation'));
  window.location.replace(fundraiserUrl);
}

const donationForm = document.querySelector('#donation-form');
const customAmount = document.querySelector('#custom-amount');
const donationStatus = document.querySelector('#donation-status');
const donationButton = donationForm?.querySelector('button[type="submit"]');

if (donationForm && customAmount && donationStatus && donationButton) {
  const amountInputs = donationForm.querySelectorAll('input[name="amount"]');
  const paymentInputs = donationForm.querySelectorAll('input[name="paymentMethod"]');
  const donationButtonLabel = donationButton.querySelector('span');

  const selectedAmount = () => {
    const selected = donationForm.querySelector('input[name="amount"]:checked');
    return selected?.value === 'custom'
      ? Math.round(Number(customAmount.value) * 100)
      : Number(selected?.value);
  };

  const requestedAmount = Number(pageParams.get('amount'));
  if (window.location.pathname === '/donate/' && Number.isSafeInteger(requestedAmount)
    && requestedAmount >= 500 && requestedAmount <= 1000000) {
    const preset = [...amountInputs].find((input) => Number(input.value) === requestedAmount);
    if (preset) preset.checked = true;
    else {
      const other = [...amountInputs].find((input) => input.value === 'custom');
      if (other) other.checked = true;
      customAmount.disabled = false;
      customAmount.required = true;
      customAmount.value = String(requestedAmount / 100);
    }
  }

  amountInputs.forEach((input) => input.addEventListener('change', () => {
    const isCustom = input.value === 'custom' && input.checked;
    customAmount.disabled = !isCustom;
    customAmount.required = isCustom;
    if (isCustom) customAmount.focus();
  }));

  const selectedPaymentMethod = () => donationForm.querySelector('input[name="paymentMethod"]:checked')?.value ?? 'stripe';
  const updatePaymentMethod = () => {
    const method = selectedPaymentMethod();
    donationForm.querySelectorAll('.payment-method').forEach((option) => {
      option.classList.toggle('is-selected', option.querySelector('input')?.checked === true);
    });
    donationButtonLabel.textContent = method === 'paypal' ? 'Continue with PayPal' : 'Continue with card';
  };
  paymentInputs.forEach((input) => input.addEventListener('change', updatePaymentMethod));
  updatePaymentMethod();

  const loadPaymentOptions = async () => {
    const paypalOption = donationForm.querySelector('[data-payment-provider="paypal"]');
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
      // Stripe remains available when provider availability cannot be checked.
    }
  };
  loadPaymentOptions();

  const donationResult = pageParams.get('donation');
  if (donationResult === 'success') {
    donationStatus.textContent = 'Thank you. Your donation was submitted securely through Stripe.';
    donationStatus.classList.add('success');
  } else if (donationResult === 'cancelled') {
    donationStatus.textContent = 'Checkout was cancelled. No payment was made.';
  }
  if (pageParams.get('paypal') === 'cancelled') {
    donationStatus.textContent = 'PayPal checkout was cancelled. No payment was made.';
  }

  const completePayPalReturn = async () => {
    if (pageParams.get('paypal') !== 'approved') return;
    const orderId = pageParams.get('token');
    if (!orderId) {
      donationStatus.textContent = 'PayPal returned without an order reference. No donation could be confirmed.';
      donationStatus.className = 'form-status error';
      return;
    }
    donationButton.disabled = true;
    donationStatus.textContent = 'Confirming your PayPal donation…';
    try {
      const response = await fetch('/api/capture-paypal-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (!response.ok || !result.completed) throw new Error(result.error || 'PayPal could not confirm this donation.');
      donationStatus.textContent = 'Thank you. Your donation was completed securely through PayPal.';
      donationStatus.className = 'form-status success';
      const cleanUrl = new URL(window.location.href);
      ['paypal', 'token', 'PayerID'].forEach((name) => cleanUrl.searchParams.delete(name));
      window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    } catch (error) {
      donationStatus.textContent = error instanceof Error ? error.message : 'PayPal could not confirm this donation. Please contact us before trying again.';
      donationStatus.className = 'form-status error';
      donationButton.disabled = false;
    }
  };

  completePayPalReturn();

  donationForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    donationStatus.className = 'form-status';

    const amount = selectedAmount();

    if (!Number.isSafeInteger(amount) || amount < 500 || amount > 1000000) {
      donationStatus.textContent = 'Choose an amount between $5 and $10,000 USD.';
      donationStatus.classList.add('error');
      return;
    }

    donationButton.disabled = true;
    donationButton.classList.add('loading');
    const paymentMethod = selectedPaymentMethod();
    donationStatus.textContent = paymentMethod === 'paypal' ? 'Opening PayPal…' : 'Opening secure checkout…';

    try {
      const response = await fetch(paymentMethod === 'paypal' ? '/api/create-paypal-order' : '/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, returnPath: '/donate/' }),
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || `${paymentMethod === 'paypal' ? 'PayPal' : 'Secure'} checkout could not be started.`);
      window.location.assign(result.url);
    } catch (error) {
      donationStatus.textContent = error instanceof Error
        ? error.message
        : 'Checkout could not be started. Please try again.';
      donationStatus.classList.add('error');
      donationButton.disabled = false;
      donationButton.classList.remove('loading');
    }
  });
}

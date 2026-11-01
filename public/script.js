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

  amountInputs.forEach((input) => input.addEventListener('change', () => {
    const isCustom = input.value === 'custom' && input.checked;
    customAmount.disabled = !isCustom;
    customAmount.required = isCustom;
    if (isCustom) customAmount.focus();
  }));

  const donationResult = new URLSearchParams(window.location.search).get('donation');
  if (donationResult === 'success') {
    donationStatus.textContent = 'Thank you. Your donation was submitted securely through Stripe.';
    donationStatus.classList.add('success');
  } else if (donationResult === 'cancelled') {
    donationStatus.textContent = 'Checkout was cancelled. No payment was made.';
  }

  donationForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    donationStatus.className = 'form-status';

    const selected = donationForm.querySelector('input[name="amount"]:checked');
    const amount = selected?.value === 'custom'
      ? Math.round(Number(customAmount.value) * 100)
      : Number(selected?.value);

    if (!Number.isSafeInteger(amount) || amount < 500 || amount > 1000000) {
      donationStatus.textContent = 'Choose an amount between $5 and $10,000 USD.';
      donationStatus.classList.add('error');
      return;
    }

    donationButton.disabled = true;
    donationButton.classList.add('loading');
    donationStatus.textContent = 'Opening secure checkout…';

    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const result = await response.json();

      if (!response.ok || !result.url) {
        throw new Error(result.error || 'Checkout could not be started.');
      }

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

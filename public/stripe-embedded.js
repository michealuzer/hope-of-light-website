(() => {
  let activeCheckout = null;

  async function responseJson(response) {
    try { return await response.json(); }
    catch { throw new Error('The payment service returned an invalid response.'); }
  }

  async function mount(payload, selector) {
    if (typeof window.Stripe !== 'function') throw new Error('Secure payment fields could not be loaded. Refresh the page and try again.');
    const response = await fetch('/api/create-embedded-checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await responseJson(response);
    if (!response.ok || !result.clientSecret || !result.publishableKey) {
      throw new Error(result.error || 'Secure checkout could not be started.');
    }
    if (!/^pk_(?:test|live)_/.test(result.publishableKey)) throw new Error('Secure checkout is not configured correctly.');
    const stripe = window.Stripe(result.publishableKey);
    activeCheckout = await stripe.initEmbeddedCheckout({
      fetchClientSecret: async () => result.clientSecret,
    });
    activeCheckout.mount(selector);
    return activeCheckout;
  }

  async function confirm(sessionId) {
    if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId || '')) throw new Error('The payment confirmation link is invalid.');
    const response = await fetch(`/api/checkout-session-status?session_id=${encodeURIComponent(sessionId)}`);
    const result = await responseJson(response);
    if (!response.ok) throw new Error(result.error || 'The donation could not be confirmed.');
    return result;
  }

  function destroy() {
    if (activeCheckout && typeof activeCheckout.destroy === 'function') activeCheckout.destroy();
    activeCheckout = null;
  }

  window.HopeStripeCheckout = { mount, confirm, destroy };
})();

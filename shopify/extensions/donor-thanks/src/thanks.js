export default function render() {
  const { lines, attributes, cost, i18n } = shopify;
  const line = lines.value[0];
  const campaign = line?.attributes.find(a => a.key === 'Cause')?.value ||
    attributes.value.find(a => a.key === 'Fund')?.value;
  if (!campaign && line?.merchandise.product.id !== 'gid://shopify/Product/15483537260907') return;
  const total = cost.totalAmount.value;
  const stack = document.createElement('s-stack');
  function add(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    stack.appendChild(node);
  }
  add('s-heading', 'Thank you for your generosity!');
  add('s-paragraph', 'Your kindness helps us continue our work. Thank you for being part of Hope Giving.');
  add('s-text', 'Campaign · ' + (campaign || 'General donation'));
  add('s-text', 'Donation amount · ' + i18n.formatCurrency(total.amount, {currency: total.currencyCode}));
  // Checkout submission can precede settlement. Never infer payment from an order ID.
  add('s-text', 'Status · Submitted');
  add('s-paragraph', 'Check your email for payment details and any next steps.');
  document.body.appendChild(stack);
}

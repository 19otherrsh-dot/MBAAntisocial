/** Opens the payment page. A full page load on purpose: that page alone may load the payment form, and the rule only takes effect when the page is loaded. */
// eslint-disable-next-line @next/next/no-location-assign-relative-destination -- as above
export const goPay = (payment: string): void => window.location.assign(`/pay/${payment}`);

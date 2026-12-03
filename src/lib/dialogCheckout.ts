/**
 * Launches Dialog (Genie Business Connect API) checkout.
 *
 * Unlike MPGS's SDK overlay, Dialog is a plain hosted-payment-LINK flow: the
 * backend (/api/payments/initialize-event or /initialize-shop) creates the
 * transaction server-side and hands back a ready-to-use `checkoutUrl` — there
 * is no client-side SDK to load or configure, just a full-page navigation.
 *
 * Nothing is decided client-side: the amount/currency/expiry were all set
 * server-side when the transaction was created, and the payment verdict later
 * comes from an authenticated server-to-server getTransaction() call in the
 * backend's return/webhook handlers — never from this redirect itself.
 * Success/cancel land back on our API's dialog/return route, which bounces
 * the browser to the booking/order page with the usual ?payment= flag.
 */
export function launchDialogCheckout({ checkoutUrl }: { checkoutUrl: string }): void {
  window.location.href = checkoutUrl;
}

export const checkoutContent = {
  title: 'Checkout',
  backToCart: 'Back to Cart',
  backToCartHref: '/cart',
  loading: 'Loading your order…',

  signedOut: {
    title: 'Sign in to check out',
    body: 'Your cart is saved to your account. Sign in to continue.',
    action: 'Sign in',
    href: '/login',
  },
  seller: {
    title: 'Checkout is for buyer accounts',
    body: 'Seller accounts can list and sell products but cannot place orders.',
    action: 'Go to your dashboard',
    href: '/dashboard',
  },
  empty: {
    title: 'Nothing to check out',
    body: 'The items for this order are no longer in your cart.',
    action: 'Back to Cart',
    href: '/cart',
  },

  delivery: {
    heading: 'Delivery details',
    fullName: 'Full name',
    phone: 'Phone number',
    phoneHint: 'The seller and courier use this to arrange delivery.',
    country: 'Country',
    countries: [
      { value: 'GB', label: 'United Kingdom' },
      { value: 'NG', label: 'Nigeria' },
    ],
    line1: 'Address line 1',
    line2: 'Address line 2 (optional)',
    city: 'Town or city',
    region: { GB: 'County (optional)', NG: 'State' },
    postcode: { GB: 'Postcode', NG: 'Postal code (optional)' },
    notes: 'Delivery notes (optional)',
    notesPlaceholder: 'Landmarks, gate codes or the best time to deliver',
  },

  errors: {
    fullName: 'Enter the name of the person receiving the order.',
    phone: 'Enter a valid phone number, including the country code.',
    line1: 'Enter the first line of the address.',
    city: 'Enter the town or city.',
    region: 'Enter the state.',
    postcode: 'Enter a valid UK postcode.',
    form: 'Check the highlighted fields and try again.',
    payment: 'We could not start your payment. Your card has not been charged. Please try again.',
    // Keyed by the error code place-order returns.
    codes: {
      empty_cart: 'The items for this order are no longer in your cart. Go back to your cart and try again.',
      unavailable: 'Some items are no longer available, or there is not enough stock. Check your cart and try again.',
      store_unavailable: 'This store is not taking orders right now. Your card has not been charged.',
      invalid_delivery: 'Check your delivery details and try again.',
      buyer_only: 'Only buyer accounts can place orders.',
    },
  },

  summary: {
    heading: 'Order summary',
    soldBy: 'Sold by',
    quantity: 'Qty',
    subtotal: 'Subtotal',
    escrowFee: 'Escrow fee',
    delivery: 'Delivery',
    deliveryValue: 'Arranged with the seller',
    total: 'Total',
    unavailable: 'Some items in this order are no longer available. Remove them from your cart to continue.',
  },

  pay: 'Pay {amount} securely',
  paying: 'Redirecting to Paystack…',
  payNote: 'You will be taken to Paystack to pay. TruTrade holds your payment in escrow until you confirm delivery.',
  currencyNote: 'Paystack may show the amount in another currency, such as Nigerian naira. Your bank converts it, so your statement may differ slightly.',
  notOpen: 'Payments are not open yet. Your cart is saved, so you can complete this order once payments go live.',
  refundsLink: 'Refund & Dispute Policy',
  refundsHref: '/refunds',
  securedBy: 'Secured by TruTrade Escrow',

  // /checkout/complete, where Paystack sends the buyer back.
  complete: {
    title: 'Payment',
    checking: 'Checking your payment with Paystack…',
    missing: {
      title: 'No payment to check',
      body: 'We could not find a payment reference in this link.',
    },
    paid: {
      title: 'Payment received',
      body: 'Thank you! Order #{order} is paid and has been sent to the seller. TruTrade holds your payment until you confirm the order arrived.',
    },
    pending: {
      title: 'Payment still processing',
      body: 'Paystack has not confirmed your payment yet. This can take a few minutes. Check My Orders shortly; you will not be charged twice.',
    },
    notPaid: {
      title: 'Payment not completed',
      body: 'Your payment did not go through and you have not been charged. Your cart is saved, so you can try again.',
    },
    review: {
      title: 'We are checking your payment',
      body: 'We received a payment for order #{order} but need to check it before sending the order to the seller. We will contact you by email.',
    },
    refunded: {
      title: 'Order refunded',
      body: 'Order #{order} was cancelled and refunded.',
    },
    error: {
      title: 'We could not check your payment',
      body: 'Something went wrong while checking. If you paid, your order will appear in My Orders shortly.',
    },
    ordersAction: 'Go to My Orders',
    ordersHref: '/orders',
    cartAction: 'Back to Cart',
    cartHref: '/cart',
    retry: 'Check again',
  },
};

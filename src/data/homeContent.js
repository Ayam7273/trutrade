export const navContent = {
  logoSrc: '/assets/logos/trutrade-logo-no-bg.png',
  logoAlt: 'TruTrade',
  links: [
    { label: 'About', href: '/about' },
    { label: 'Services', href: '/services' },
    { label: 'Store', href: '/store' },
    { label: 'Blogs', href: '/blogs' },
    { label: 'Contact', href: '/contact' },
  ],
  login: 'Log in',
  signup: 'Sign up for free',
  dashboard: 'Dashboard',
  marketplace: 'Marketplace',
  finishSetup: 'Finish setup',
  signOut: 'Sign out',
  signOutError: 'Could not sign out. Please try again.',
};

export const heroContent = {
  headline: 'Secure Escrow & Payment Platform for Marketplaces',
  headlineLines: ['Secure Escrow & Payment Platform for', 'Marketplaces'],
  subtext:
    'Escrow for the UK ⇄ Nigeria trade corridor. Building trust, fulfilling needs easily.',
  cta: 'Get Started',
};

export const featuresContent = {
  items: [
    {
      id: 'escrow',
      title: 'Secure Escrow Payment',
      description:
        'Lock in funds until product is delivered, milestones, splits, and safety for both parties.',
      icon: '/assets/icons/secure-escrow-payment.svg',
    },
    {
      id: 'wallet',
      title: 'Smart Multi-Currency Wallet',
      description:
        'Hold, receive, and withdraw payments in multiple currencies from one wallet.',
      icon: '/assets/icons/smart-multi-currency-wallet.svg',
    },
    {
      id: 'marketplace',
      title: 'Marketplace Opportunities',
      description:
        'Find & buy product - all backed by secure escrow, verified sellers, and fast payouts.',
      icon: '/assets/icons/marketplace-opportunities.svg',
    },
  ],
};

export const infraContent = {
  badge: '01',
  title: 'Escrow Infrastructure for Securing Digital Transactions',
  body: 'Trutrade helps online businesses across the UK and Nigeria hold funds securely, release payments on completion, and scale trust across both parties in a transaction.',
  image: '/assets/images/homepage-img1.png',
  imageAlt: 'Illustration of a locked shield and certified document representing secure escrow.',
};

export const activityContent = {
  badge: '02',
  title: 'Trade and ecommerce, with more certainty',
  body: 'Keep transaction terms, escrow payments, and delivery confirmation connected in one flow.',
  image: '/assets/images/homepage-img2.png',
  imageAlt: 'Mobile widget showing recent paid and received escrow activity.',
};

export const testimonialsContent = {
  title: 'Why Buyers & Sellers Trust Us?',
  subtext:
    'Discover why sellers & buyers rely on trutrade to secure their business transactions.',
  prevAria: 'Previous testimonial',
  nextAria: 'Next testimonial',
  arrowLeft: '/assets/icons/Arrow left.svg',
  arrowRight: '/assets/icons/Arrow right.svg',
  items: [
    {
      id: 1,
      quote:
        'Funds stay locked until delivery is confirmed. That peace of mind is why we trust TruTrade for every UK–NG shipment.',
      name: 'Adaeze Nwosu',
      role: 'Nigerian Seller',
      rating: 5,
    },
    {
      id: 2,
      quote:
        'Payment remains protected until every order arrives. That certainty is why we choose TruTrade for every UK–NG transaction.',
      name: 'John Smith',
      role: 'UK Seller',
      rating: 5,
    },
    {
      id: 3,
      quote:
        'The buyer’s funds are secured until completion. That confidence keeps our UK–NG trade moving smoothly with TruTrade everywhere.',
      name: 'Jason Kenny',
      role: 'UK Buyer',
      rating: 5,
    },
    {
      id: 4,
      quote:
        'Money is released after results are checked. That assurance is why we trust TruTrade to protect UK–NG deals.',
      name: 'Amira Bello',
      role: 'Nigerian Seller',
      rating: 5,
    },
    {
      id: 5,
      quote:
        'Escrow keeps every step accountable until delivery. That reliability is why our UK–NG team chooses TruTrade for payments.',
      name: 'Daniel Okoye',
      role: 'UK Seller',
      rating: 5,
    },
  ],
};

export const blogContent = {
  title: 'Practical guides for safer trade',
  intro:
    'Understand escrow, agree clear transaction terms, and keep useful records for cross-border orders.',
  viewAll: 'Explore all guides',
  viewAllHref: '/blogs',
  posts: [
    {
      id: 1,
      tags: ['Escrow basics'],
      title: 'How escrow protects a cross-border transaction',
      excerpt:
        'Agree the amount, delivery terms, and confirmation steps before funding. Escrow holds the money while the seller completes the agreed work.',
    },
    {
      id: 2,
      tags: ['Trade checklist'],
      title: 'What to agree before funding a transaction',
      excerpt:
        'Set out what is being sold, the price and currency, delivery method, timeline, and how both sides will confirm completion.',
    },
    {
      id: 3,
      tags: ['Cross-border trade'],
      title: 'Keep a clear record of an international order',
      excerpt:
        'Keep the agreed terms, payment record, delivery updates, and confirmation together so both parties can track progress.',
    },
  ],
};

export const loopContent = {
  title: 'Keep everyone in the loop',
  subtext:
    'Keep both parties aligned on the transaction terms, delivery progress, and confirmation needed before funds are released.',
  image: '/assets/images/homepage-img3.png',
  imageAlt: 'Dispute dashboard showing in-progress and completed cases for both parties.',
};

export const newsletterContent = {
  title: 'Join Our Newsletter Now',
  body: 'Stay updated with the latest insights, trade opportunities, and secure payment tips from TruTrade.',
  placeholder: 'Enter your email address',
  cta: 'Subscribe',
  emptyError: 'Please enter your email address.',
  invalidError: 'Please enter a valid email address.',
  image: '/assets/images/newsletter-img.png',
};

export const footerContent = {
  logoSrc: '/assets/logos/trutrade-logo-no-bg.png',
  logoAlt: 'TruTrade',
  tagline:
    'Escrow payments for UK-Nigeria trade, with funds held until agreed transaction terms are met.',
  columns: [
    {
      title: 'Quick Links',
      links: [
        { label: 'About', href: '/about' },
        { label: 'Services', href: '/services' },
        { label: 'Guides', href: '/blogs' },
        { label: 'Contact', href: '/contact' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Terms of Service', href: '/terms' },
        { label: 'Privacy Policy', href: '/privacy' },
        { label: 'Refunds & Disputes', href: '/refunds' },
      ],
    },
  ],
  market: {
    title: 'Trade Corridor',
    value: 'United Kingdom and Nigeria',
  },
  copyright: 'Copyright ©2026 TruTrade',
};

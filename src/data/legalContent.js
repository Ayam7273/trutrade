// Policy pages: Terms of Service, Privacy Policy, Refund & Dispute Policy.
//
// These are working drafts written for TruTrade's escrow flow and must be
// reviewed by a qualified lawyer before public launch. Fill in
// `legalDetails` once; every {placeholder} in the documents below reads from
// it. Set `legalDraft` to false after review to remove the draft banner.

export const legalDraft = true;

export const legalDetails = {
  company: '[Company legal name]',
  companyNumber: '[Company registration number]',
  address: '[Registered office address]',
  supportEmail: '[support@yourdomain]',
  privacyEmail: '[privacy@yourdomain]',
  escrowFee: '5%',
  autoReleaseDays: '[7]',
  disputeDays: '[7]',
  governingLaw: 'England and Wales',
  lastUpdated: '[Date]',
};

export const legalCommon = {
  draftNotice:
    'Draft for review. This policy has not yet been approved by a lawyer, and details in [square brackets] still need to be confirmed.',
  lastUpdatedLabel: 'Last updated',
  contentsLabel: 'On this page',
  relatedLabel: 'Related policies',
};

export const legalNav = [
  { id: 'terms', label: 'Terms of Service', href: '/terms' },
  { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
  { id: 'refunds', label: 'Refund & Dispute Policy', href: '/refunds' },
];

export const termsContent = {
  id: 'terms',
  title: 'Terms of Service',
  intro:
    'These terms govern your use of TruTrade, an online marketplace that connects buyers and sellers trading between the United Kingdom and Nigeria and holds payments in escrow until delivery is confirmed. By creating an account or placing an order you agree to these terms.',
  sections: [
    {
      id: 'about',
      heading: 'About us',
      paragraphs: [
        'TruTrade is operated by {company} (company number {companyNumber}), whose registered office is at {address}. In these terms, "TruTrade", "we" and "us" mean {company}. You can contact us at {supportEmail}.',
      ],
    },
    {
      id: 'accounts',
      heading: 'Your account',
      paragraphs: [
        'You must be at least 18 years old and able to enter into a binding contract to use TruTrade. When you sign up you choose to be a buyer or a seller. That choice cannot be changed later; if you need both, contact us.',
        'You must give accurate information and keep it up to date. You are responsible for keeping your password secure and for everything that happens under your account. Tell us straight away at {supportEmail} if you think someone else has accessed it.',
      ],
    },
    {
      id: 'verification',
      heading: 'Identity verification',
      paragraphs: [
        'We may ask you to verify your identity, for example with a passport or driving licence and a selfie, through our verification partner. We may limit or suspend features, including payouts, until verification is complete or if verification fails.',
      ],
    },
    {
      id: 'role',
      heading: 'Our role in a sale',
      paragraphs: [
        'Each sale is a contract between the buyer and the seller. TruTrade is not the seller of any item listed on the marketplace and is not a party to that contract. Our role is to provide the marketplace, process payment through our payment provider, hold the payment in escrow and release or refund it under these terms and our Refund & Dispute Policy.',
        'Sellers are responsible for their listings, the items they sell, delivery, and complying with the law, including product safety, consumer protection, import and export rules, and tax.',
      ],
    },
    {
      id: 'escrow',
      heading: 'Payments and escrow',
      paragraphs: [
        'Prices on TruTrade are shown in pounds sterling (GBP). When you place an order you pay the item price plus an escrow fee of {escrowFee} of the order subtotal. Delivery costs, where they apply, are agreed with the seller. Payments are processed by our payment provider, Paystack, and are subject to its terms.',
        'We hold your payment in escrow and do not release it to the seller until one of the following happens:',
      ],
      list: [
        'you confirm that you have received the order as described;',
        'the order is marked as delivered and you do not confirm receipt or raise a dispute within {autoReleaseDays} days; or',
        'a dispute is resolved in the seller\'s favour.',
      ],
      after: [
        'Funds held in escrow do not earn interest. The escrow fee is non-refundable except where our Refund & Dispute Policy says otherwise.',
      ],
    },
    {
      id: 'sellers',
      heading: 'Additional terms for sellers',
      list: [
        'List only items you own or are authorised to sell, and describe them accurately, including condition, price and stock.',
        'Dispatch orders promptly and keep proof of postage and delivery.',
        'Do not ask buyers to pay you outside TruTrade. Payments made outside the platform are not protected by escrow.',
        'Payouts are made to the account you have verified with us, in the currency and on the timescales shown in your dashboard. We may deduct refunds, chargebacks and fees owed to us from your balance.',
        'You are responsible for any taxes due on your sales.',
      ],
    },
    {
      id: 'prohibited',
      heading: 'Prohibited items and conduct',
      paragraphs: ['You must not use TruTrade to:'],
      list: [
        'sell items that are illegal, counterfeit, stolen, dangerous, or restricted in the United Kingdom or Nigeria;',
        'commit fraud, launder money, or finance any unlawful activity;',
        'mislead other users, post false reviews, or interfere with another user\'s transaction;',
        'attempt to access accounts or data that are not yours, or disrupt the platform.',
      ],
      after: [
        'We may remove listings, withhold payouts while we investigate, and suspend or close accounts that break these terms. Where the law requires, we may report activity to the relevant authorities.',
      ],
    },
    {
      id: 'liability',
      heading: 'Our liability',
      paragraphs: [
        'Nothing in these terms limits liability that cannot be limited by law, including for death or personal injury caused by negligence, or for fraud. If you are a consumer, nothing in these terms affects your statutory rights.',
        'We are not responsible for the quality, safety or legality of items listed by sellers, or for losses caused by events outside our reasonable control. Subject to the paragraph above, our total liability to you for any claim relating to an order is limited to the amount you paid for that order, including the escrow fee.',
      ],
    },
    {
      id: 'ending',
      heading: 'Closing your account',
      paragraphs: [
        'You can close your account at any time by contacting us, once any open orders, disputes and payouts are settled. We may suspend or close your account if you break these terms, if we are required to by law, or to protect other users.',
      ],
    },
    {
      id: 'changes',
      heading: 'Changes to these terms',
      paragraphs: [
        'We may update these terms from time to time. We will give you reasonable notice of material changes by email or on the platform. Orders already placed are governed by the terms in force when they were placed.',
      ],
    },
    {
      id: 'law',
      heading: 'Governing law',
      paragraphs: [
        'These terms are governed by the laws of {governingLaw}, and the courts of {governingLaw} have jurisdiction. If you are a consumer living elsewhere, you may also have the benefit of mandatory protections under the law of your country and may bring proceedings there.',
      ],
    },
  ],
};

export const privacyContent = {
  id: 'privacy',
  title: 'Privacy Policy',
  intro:
    'This policy explains what personal data TruTrade collects, why we use it, who we share it with, and the rights you have. It applies to our website, marketplace and seller dashboard.',
  sections: [
    {
      id: 'controller',
      heading: 'Who we are',
      paragraphs: [
        '{company} ({companyNumber}), {address}, is the controller of your personal data. For any privacy question or request, email {privacyEmail}.',
        'We process personal data in line with the UK General Data Protection Regulation and Data Protection Act 2018 and, for users in Nigeria, the Nigeria Data Protection Act 2023.',
      ],
    },
    {
      id: 'collect',
      heading: 'Data we collect',
      list: [
        'Account details: name, email address, phone number, password (stored in hashed form), role and country.',
        'Identity verification: if you verify your identity, our verification partner processes your identity document, selfie and the result of its checks. We receive the outcome, not a copy of your documents, unless the law requires otherwise.',
        'Store and listing details (sellers): store name, description, contact details, location, logo, banner and product information and images.',
        'Orders: items, prices, delivery name and address, delivery notes, order history and messages about an order.',
        'Payments: payment status and references from Paystack. We do not see or store your full card details.',
        'Payout details (sellers): the bank account you give us for payouts.',
        'Technical data: IP address, browser and device information, and logs needed to keep the service secure and working.',
      ],
    },
    {
      id: 'use',
      heading: 'How we use your data and our legal basis',
      list: [
        'To create and run your account, process orders, hold and release escrow payments, and pay sellers. Legal basis: performance of our contract with you.',
        'To verify identities, prevent fraud and money laundering, and keep records required by law. Legal basis: legal obligation and our legitimate interest in keeping the platform safe.',
        'To send service messages such as order updates, security alerts and policy changes. Legal basis: performance of our contract.',
        'To handle disputes, support requests and legal claims. Legal basis: our legitimate interests.',
        'To send marketing emails, only where you have opted in. Legal basis: consent, which you can withdraw at any time.',
      ],
    },
    {
      id: 'share',
      heading: 'Who we share data with',
      paragraphs: [
        'We share data only as needed to run TruTrade:',
      ],
      list: [
        'With the other party to your order: a seller receives the buyer\'s name, delivery address, phone number and delivery notes; a buyer sees the seller\'s store details.',
        'With service providers that process data for us: Supabase (database, authentication and file storage), Paystack (payments and payouts), our identity verification partner, our email provider, and our website host.',
        'With courts, regulators, law enforcement or professional advisers where the law requires it or to protect our rights and users.',
      ],
      after: ['We do not sell your personal data.'],
    },
    {
      id: 'transfers',
      heading: 'International transfers',
      paragraphs: [
        'TruTrade connects users in the United Kingdom and Nigeria, and some of our service providers process data in other countries. Where data leaves the UK or Nigeria we rely on adequacy decisions or approved safeguards, such as the UK International Data Transfer Agreement or standard contractual clauses.',
      ],
    },
    {
      id: 'retention',
      heading: 'How long we keep data',
      paragraphs: [
        'We keep account data while your account is open. We keep order, payment and verification records for as long as the law requires after an order completes, typically up to six years for financial records, and then delete or anonymise them.',
      ],
    },
    {
      id: 'rights',
      heading: 'Your rights',
      paragraphs: ['Depending on where you live, you have the right to:'],
      list: [
        'access the personal data we hold about you;',
        'have inaccurate data corrected;',
        'have your data deleted, where we no longer need to keep it;',
        'restrict or object to certain processing;',
        'receive your data in a portable format;',
        'withdraw consent at any time, where we rely on consent.',
      ],
      after: [
        'To exercise these rights, email {privacyEmail}. If you are unhappy with how we handle your data, you can complain to the Information Commissioner\'s Office (ico.org.uk) in the UK or the Nigeria Data Protection Commission (ndpc.gov.ng) in Nigeria.',
      ],
    },
    {
      id: 'storage',
      heading: 'Cookies and local storage',
      paragraphs: [
        'We use only storage that is strictly necessary to run the service, such as keeping you signed in. We do not use advertising or analytics cookies. Our pages load fonts and icons from Google Fonts and Cloudflare, which receive your IP address to deliver them. If we add optional cookies in future, we will ask for your consent first.',
      ],
    },
    {
      id: 'security',
      heading: 'Security',
      paragraphs: [
        'We use encryption in transit, access controls on our database, and trusted payment and verification providers. No system is completely secure, so please use a strong, unique password and tell us if you suspect misuse of your account.',
      ],
    },
    {
      id: 'changes',
      heading: 'Changes to this policy',
      paragraphs: [
        'We will post any changes on this page and update the date above. If a change materially affects how we use your data, we will tell you by email or on the platform.',
      ],
    },
  ],
};

export const refundsContent = {
  id: 'refunds',
  title: 'Refund & Dispute Policy',
  intro:
    'Every order on TruTrade is paid into escrow. The seller is paid only once you have received what you ordered. This policy explains how refunds, cancellations and disputes work.',
  sections: [
    {
      id: 'how',
      heading: 'How escrow protects your order',
      list: [
        'You pay for your order, and we hold the payment in escrow.',
        'The seller dispatches the order and marks it as sent.',
        'When it arrives, you confirm receipt and the payment is released to the seller.',
        'If you do not confirm receipt or raise a dispute within {autoReleaseDays} days of the order being marked delivered, the payment is released automatically.',
      ],
    },
    {
      id: 'cancel',
      heading: 'Cancelling before dispatch',
      paragraphs: [
        'You can cancel an order before the seller marks it as dispatched. You will receive a full refund, including the escrow fee. A seller may also cancel an order it cannot fulfil, in which case you receive a full refund.',
      ],
    },
    {
      id: 'eligible',
      heading: 'When you can ask for a refund',
      paragraphs: ['You can raise a dispute before the payment is released if:'],
      list: [
        'your order has not arrived by the delivery date the seller gave;',
        'the item is significantly different from its description or photos;',
        'the item is damaged, faulty or counterfeit; or',
        'items are missing from the order.',
      ],
      after: [
        'Change-of-mind returns are at the seller\'s discretion, unless the law gives you a right to cancel. If the seller is a business and you are a consumer, you may have additional statutory rights.',
      ],
    },
    {
      id: 'dispute',
      heading: 'How to raise a dispute',
      list: [
        'Raise a dispute from your order page within {disputeDays} days of delivery, or of the expected delivery date if the order has not arrived. While a dispute is open, the payment stays in escrow.',
        'Tell us what went wrong and include evidence, such as photos, messages and delivery records.',
        'The seller can respond with their own evidence. We encourage both sides to resolve the issue together first.',
        'If you cannot agree, TruTrade reviews the evidence and decides whether to release the payment to the seller, refund you in full, or refund you in part. We aim to decide within [10] working days.',
      ],
    },
    {
      id: 'returns',
      heading: 'Returning items',
      paragraphs: [
        'If we decide a refund depends on the item being returned, we will tell you how to return it. In general, the seller pays return postage where the item was not as described, faulty or damaged, and the buyer pays where a return is for any other reason. Keep proof of postage until the refund is complete.',
      ],
    },
    {
      id: 'timing',
      heading: 'How refunds are paid',
      paragraphs: [
        'Refunds are paid to your original payment method through Paystack. Once we approve a refund, it usually reaches you within [5–10] working days, depending on your bank. The escrow fee is refunded when an order is cancelled before dispatch or a dispute is decided in your favour.',
      ],
    },
    {
      id: 'chargebacks',
      heading: 'Chargebacks',
      paragraphs: [
        'Please raise a dispute with us before contacting your bank. If you open a chargeback while a TruTrade dispute is in progress, we may pause our review until the bank decides.',
      ],
    },
    {
      id: 'contact',
      heading: 'Contact',
      paragraphs: [
        'For help with an order or a dispute, email {supportEmail} with your order number.',
      ],
    },
  ],
};

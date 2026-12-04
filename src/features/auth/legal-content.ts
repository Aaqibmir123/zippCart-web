import { APP_NAME } from "../../lib/brand";
import { REVIEW_POLICY } from "../../lib/contracts/review-policy";

export type LegalDocument = {
  title: string;
  eyebrow: string;
  intro: string;
  sections: { title: string; body: string }[];
};

// Content describes the current build. Confirm operator/contact details,
// retention, service providers and commercial policies before publication.
export const termsDocument: LegalDocument = {
  title: "Terms & Conditions",
  eyebrow: `SHOPPING WITH ${APP_NAME.toUpperCase()}`,
  intro: "A few things to know before you start shopping.",
  sections: [
    {
      title: "Using ZippCart",
      body: "Use your own mobile number to sign in and keep your verification codes private. Provide accurate profile and delivery details, and use the app only for lawful purposes.",
    },
    {
      title: "Your account",
      body: "Sign in with a verified mobile number to browse products, save favourites and manage your cart. Existing order history remains available. Your shopping records belong to your account.",
    },
    {
      title: "Products & prices",
      body: "Check the products, quantities, prices and any displayed charges in your cart before proceeding. Prices and availability may change. The total shown for an order applies to the items and quantities confirmed at checkout.",
    },
    {
      title: "Checkout & payment",
      body: "Checkout is currently disabled. New orders, cash-on-delivery checkout and online payments are unavailable. You can browse and manage your cart while ordering is marked Coming soon. The app does not collect card details or UPI PINs.",
    },
    {
      title: "Order details",
      body: "You can review saved orders in Order history. Reordering adds the selected products and quantities to your cart for another review before checkout; it does not automatically place an order.",
    },
    {
      title: "Return & Refund Policy",
      body: "For new orders carrying the 5-day parcel policy, request a voluntary return within 5 calendar days (120 elapsed hours) of the confirmed physical delivery time of each seller parcel. Each item's deadline appears in Order Details. Earlier orders and existing cases retain their original policy commitments.",
    },
    {
      title: "Product condition and eligibility",
      body: "Voluntary returns must be unused, unwashed and in original condition, with applicable tags intact. Reasonable try-on is permitted. No category-specific exclusion is currently active. Eligible remaining items and quantities may be requested separately within their own parcel deadlines; duplicate or excessive claims are not allowed.",
    },
    {
      title: "Return charges and refund estimate",
      body: "For voluntary returns due to personal preference, incorrect size selection or change of mind, the approved future reverse-shipping basis is the applicable original parcel shipping charge shown at checkout. Original delivery and COD charges are non-refundable for voluntary returns. The new reverse-shipping deduction is not currently active: the current refund estimate is the saved purchase price of the selected items, with no new reverse-shipping deduction. Any future deduction and partial-return allocation must be verified and disclosed before purchase and return confirmation.",
    },
    {
      title: "Seller-fault claims and support",
      body: "Verified damaged, defective, incorrect or misdescribed products have free return shipping. Damaged, defective, incorrect, misdescribed, missing and applicable late-delivery claims can be raised through Contact support even after the voluntary return window. The voluntary window and condition rules do not limit applicable statutory consumer remedies. Such claims require review; no automatic rejection based only on the voluntary deadline.",
    },
    {
      title: "Refunds and exchanges",
      body: "Requests are reviewed by Admin. Submission does not book collection or issue a refund. Approved prepaid refunds return to the original payment method; COD refunds use the confirmed UPI or bank details. The current estimated item refund and active deductions are shown before return submission. Exchange stock and inspection must be confirmed. No guaranteed completion timeline is currently offered.",
    },
    {
      title: "Return & Exchange Shipping Cover",
      body: "Currently unavailable for purchase. When offered, the optional ₹139 service is selected explicitly for each eligible original seller parcel. It covers one eligible voluntary return pickup OR one same-product size/color exchange with reverse pickup and replacement delivery. ZippCart bears covered shipping cost overruns. It is not unlimited returns, does not charge the merchandise again and does not extend the saved 120-hour parcel deadline starting at Admin-confirmed physical delivery. Existing orders retain their saved policy. Return rights remain available without this service and the current return-shipping deduction stays ₹0. Any future additional claim charges require prior disclosure and consent.",
    },
    {
      title: "Shipping cover collection and refunds",
      body: "Prepaid coverage requires verified payment. COD cover is payable on delivery and requires verified collection. Approval reserves coverage; physical reverse collection consumes it. Failed pickups remain the same claim. Pre-pickup rejection or cancellation releases the benefit after manual courier booking and expenses are resolved, without undisclosed penalties. Timely eligible claims continue after expiry. Verified seller-fault remedies never consume voluntary coverage. Inspection and replacement availability require Admin review; an unavailable replacement can be resolved as a refund in the same case. Collected service fees are refundable for canceled or undelivered parcels or inability to provide the promised service. Expiry alone does not refund unused coverage on a successfully delivered parcel. Approval is not proof of refund payment; follow recorded status and references. Statutory consumer remedies remain available beyond five days.",
    },
    {
      title: "Shipping cover refund records",
      body: "When offered, service-fee refunds are limited to verified collections. Prepaid refunds use the original payment channel; COD refunds require reconciled collection and verified manual payout evidence. Partial merchandise refunds do not automatically refund unrelated parcel cover. Applicable full-parcel seller-fault refunds and inability to provide the service require Admin review. Cancellation and undelivered-order refunds include each refundable cover fee once, excluding earlier fee refunds. Order details distinguish pending, failed and completed refunds; authorization alone is not completion. An order financial statement is not a tax invoice or paid receipt.",
    },
    {
      title: "Responsible use",
      body: "Do not attempt to access another person's account, interfere with the service or upload content you do not have permission to use. Only add profile information and photos you are entitled to share.",
    },
    {
      title: "Updates to these terms",
      body: "These terms describe the current app experience. Changes to available features or shopping services may require updates to this page. Review the latest version when using a new feature.",
    },
    { title: "Reviews, seller replies & moderation", body: REVIEW_POLICY },
  ],
};

export const privacyDocument: LegalDocument = {
  title: "Privacy Policy",
  eyebrow: "YOUR INFORMATION",
  intro: "Understand what you share and how the app uses it.",
  sections: [
    {
      title: "Seller registration",
      body: "If you register a store, ZippCart receives your store and owner details, address, mobile number, store front photo, Aadhaar card, PAN card, shop license and chosen payout details. Owner contact information, the full address, document images and payout details are encrypted by the backend before database storage. Store summary information and the time and version of your Seller Terms acceptance are also saved. Registration starts as pending and does not activate a store. Signing out does not delete a submitted registration.",
    },
    {
      title: "Information you provide",
      body: "When you sign in, ZippCart uses your mobile number to identify your account. You can add a full name, email address and profile photo. Saved delivery addresses include the recipient's name, phone number and address details.",
    },
    {
      title: "Your shopping activity",
      body: "The app stores your cart, quantities, favourites and saved orders so you can return to them. Order records include the selected products, prices and delivery address supplied at checkout.",
    },
    {
      title: "Optional location sharing",
      body: "When a delivery address form uses location-based autofill, ZippCart sends your current coordinates through its backend to LocationIQ to look up nearby address details. You can instead enter your address manually. Separately, with your permission, ZippCart can save a fresh device location, its accuracy and capture time at checkout to help with delivery. It is saved securely with the order and can be viewed by the order admin. Order locations are retained with order records unless you delete your account, which removes them. You can deny location permission and still place an order. The app does not capture location on startup or track location in the background. You can revoke location permission in device settings; this stops future capture but does not delete previously saved order locations. Latest-location records saved by older app versions expire after 30 days.",
    },
    {
      title: "How information is used",
      body: "Account information supports sign-in and your profile. Shopping information supports your cart, saved addresses, checkout and order history. The service also records operational request logs to help diagnose errors.",
    },
    {
      title: "Device storage",
      body: "The app remembers whether you have completed the introduction on this device. Account sessions let you stay signed in. Shopping and profile records are stored by the account backend; clearing device storage does not delete these account records.",
    },
    {
      title: "Crash diagnostics",
      body: "Release builds use Sentry to help diagnose crashes. Diagnostic reports can include app and operating-system versions, device details and crash stack traces. JavaScript reports filter out request and user context and remove error-message text. Native crash reporting is also enabled; its data handling follows the SDK and project configuration. Session replay, screenshots and view-hierarchy capture are disabled.",
    },
    {
      title: "Reviews, reports & blocked authors",
      body: "Product reviews and seller replies are visible to other shoppers. Reports are sent to moderators with the selected reason and your account identifier to help prevent abuse. Blocking an author hides their reviews and seller replies from your signed-in account without changing what other shoppers see. You can manage blocked authors in the reviews section. Blocking preferences are stored with your account and removed when that account is deleted.",
    },
    {
      title: "Profile photos",
      body: "Choosing a profile photo opens your device's image picker. The selected image is resized and sent to the backend to save with your profile. You can replace or remove it from your profile.",
    },
    {
      title: "Account storage & your choices",
      body: "Signed-in profile and shopping records are stored by the backend used by ZippCart. You can edit your name and email, remove your profile photo, and manage saved addresses and favourites in the app. You can request account deletion from the account menu after verifying your phone number. Deletion removes your profile, saved addresses, cart, favourites, device tokens, sessions, reviews and return photos. Completed order records are retained for service records after personal delivery details and captured location are removed. Deletion is unavailable while orders or returns are unresolved; store accounts must contact support.",
    },
    {
      title: "Payments & future changes",
      body: "UPI payments are not active in this version, and the app does not ask for a UPI PIN or card details. This policy will need to reflect any new data handling when additional services become available.",
    },
  ],
};

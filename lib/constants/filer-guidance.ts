export interface VerifiedFilerGuidance {
  title: string;
  summary: string;
  legalBasis: string;
  authority: string;
  steps: Array<{
    step: number;
    title: string;
    description: string;
    requirements: string[];
  }>;
  benefits: string[];
  penaltiesForNonFiling: string[];
  portalUrl: string;
}

/**
 * Verified step-by-step guidance under Pakistani law (Income Tax Ordinance, 2001)
 * explaining how a citizen can become an active filer.
 * Client-safe constant (no server-only imports).
 */
export const VERIFIED_NON_FILER_GUIDANCE: VerifiedFilerGuidance = {
  title: "How to Become an Active Filer in Pakistan",
  summary:
    "Under Section 181 and Section 114 of the Income Tax Ordinance, 2001, any citizen with taxable income or owning specified assets is required to register with the Federal Board of Revenue (FBR) and file an annual Income Tax Return to appear on the Active Taxpayers List (ATL).",
  legalBasis:
    "Income Tax Ordinance, 2001 (Sections 114, 181, 182, and 100BA read with Tenth Schedule)",
  authority: "Federal Board of Revenue (FBR), Government of Pakistan",
  portalUrl: "https://iris.fbr.gov.pk",
  steps: [
    {
      step: 1,
      title: "Obtain National Tax Number (NTN) via Iris Portal",
      description:
        "Visit the official FBR Iris portal (iris.fbr.gov.pk) and click 'Registration for Unregistered Person'. Enter your 13-digit CNIC, mobile number (registered in your own name), and email address.",
      requirements: [
        "13-digit valid Computerized National Identity Card (CNIC)",
        "Active mobile phone SIM registered on your own CNIC",
        "Personal active email address for verification codes",
      ],
    },
    {
      step: 2,
      title: "Complete E-Enrollment & Profile Details",
      description:
        "Submit the SMS and email verification codes. Log in using your assigned password and PIN. Complete Form 181 (Application for Registration) with your residential address and bank account details.",
      requirements: [
        "Utility bill (electricity or gas) of current residence",
        "International Bank Account Number (IBAN) certificate or cheque copy",
      ],
    },
    {
      step: 3,
      title: "Prepare & Submit Income Tax Return (Form 114)",
      description:
        "Navigate to 'Declaration' -> 'Returns/Statements' -> select the relevant Tax Year (July 1 to June 30). Declare all sources of annual income (salary, business, rental, foreign, capital gains) and agricultural income if applicable.",
      requirements: [
        "Salary certificates / employer tax deduction (Section 149 certificates)",
        "Annual bank account statement (1st July to 30th June) with withholding tax certificates (Section 231A/236)",
        "Proof of any vehicle, property, or investment tax deductions",
      ],
    },
    {
      step: 4,
      title: "Complete Wealth Statement (Section 116)",
      description:
        "Reconcile your opening wealth, total income, annual personal expenses, and closing wealth. The wealth reconciliation must balance to zero before submission.",
      requirements: [
        "Personal expenditure records for the year",
        "Details of assets: residential/commercial property, vehicles, bank balances, prize bonds",
      ],
    },
    {
      step: 5,
      title: "Verify Active Taxpayer List (ATL) Status & Surcharge if Late",
      description:
        "Once your return is submitted before the official deadline (or late with payment of the ATL Surcharge under Section 182A: PKR 1,000 for individuals), your name is immediately updated on the weekly Active Taxpayers List.",
      requirements: [
        "Payment of ATL surcharge (Challan PSID via e-payment) if filing after statutory deadline",
      ],
    },
  ],
  benefits: [
    "50% to 100% lower withholding tax rates on banking transactions and cash withdrawals",
    "Significantly lower capital gains and transfer taxes when buying or selling real estate",
    "Substantially lower motor vehicle token tax, registration, and transfer fees",
    "Reduced tax rates on dividend income, prize bonds, and bank interest/profit",
  ],
  penaltiesForNonFiling: [
    "Double withholding tax rates across real estate, vehicles, and financial transactions (Tenth Schedule)",
    "Inability to purchase certain high-value assets or commercial properties",
    "Statutory penalty notices under Section 182 of the Income Tax Ordinance, 2001",
  ],
};

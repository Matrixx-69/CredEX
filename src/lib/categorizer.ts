import type { TransactionCategory, TransactionType } from "./types";

interface CategoryRule {
  category: TransactionCategory;
  patterns: RegExp[];
  flag?: string;
}

const CREDIT_RULES: CategoryRule[] = [
  {
    category: "Refund / Reversal",
    patterns: [
      /\brefund\b/i,
      /\breversal\b/i,
      /\brev\b/i,
      /\bcashback\b/i,
      /\breturn\b/i,
      /\bchargeback\b/i,
    ],
    flag: "EXCLUDED_FROM_INCOME",
  },
  {
    category: "Gig / Stipend",
    patterns: [
      /\bstipend\b/i,
      /\bsalary\b/i,
      /\bpayroll\b/i,
      /\bupwork\b/i,
      /\bfiverr\b/i,
      /\bswiggy\s*partner\b/i,
      /\bzomato\s*partner\b/i,
      /\buber\s*payout\b/i,
      /\brapido\b/i,
      /\brazorpay\s*payout\b/i,
      /\bfreelance\b/i,
      /\binternship\b/i,
    ],
  },
  {
    category: "Inflow / Allowance",
    patterns: [
      /\ballowance\b/i,
      /\bpocket\s*money\b/i,
      /\bpapa\b/i,
      /\bmom\b/i,
      /\bfather\b/i,
      /\bmother\b/i,
      /\bparents\b/i,
      /\bfamily\b/i,
      /\bneft\b/i,
      /\bimps\b/i,
      /\bupi\b/i,
    ],
  },
];

const DEBIT_RULES: CategoryRule[] = [
  {
    category: "Fees & Bounces",
    patterns: [
      /\bbounce\b/i,
      /\bnach\s*return\b/i,
      /\becs\s*return\b/i,
      /\bchq\s*return\b/i,
      /\binsufficient\b/i,
      /\bmin\s*bal\b/i,
      /\bamb\s*charge\b/i,
      /\bpenalty\b/i,
      /\blate\s*fee\b/i,
      /\bunpaid\b/i,
    ],
    flag: "BOUNCE_OR_PENALTY",
  },
  {
    category: "Gaming / High-Risk",
    patterns: [
      /\bdream11\b/i,
      /\bmpl\b/i,
      /\bwinzo\b/i,
      /\brummy\b/i,
      /\bpoker\b/i,
      /\bbet365\b/i,
      /\b1xbet\b/i,
      /\bstake\b/i,
      /\bzupee\b/i,
      /\bmy11circle\b/i,
      /\bcasino\b/i,
    ],
    flag: "HIGH_RISK_GAMING",
  },
  {
    category: "EMI / Loan",
    patterns: [
      /\bemi\b/i,
      /\bloan\b/i,
      /\bbajaj\s*fin/i,
      /\bsnapmint\b/i,
      /\blazypay\b/i,
      /\bsimpl\b/i,
      /\bkreditbee\b/i,
      /\bnavi\b/i,
      /\bslice\b/i,
      /\bpostpe\b/i,
      /\bzestmoney\b/i,
      /\bhdfc\s*card\b/i,
      /\bsbi\s*card\b/i,
    ],
  },
  {
    category: "Rent / PG",
    patterns: [
      /\brent\b/i,
      /\bhostel\b/i,
      /\bpg\b/i,
      /\bnobroker\b/i,
      /\bzolo\b/i,
      /\bstanza\b/i,
      /\bcolive\b/i,
    ],
  },
  {
    category: "Savings / SIP",
    patterns: [
      /\bsip\b/i,
      /\bgroww\b/i,
      /\bzerodha\b/i,
      /\bkuvera\b/i,
      /\bcoin\b/i,
      /\bmutual\s*fund\b/i,
      /\bppf\b/i,
      /\brd\s*installment\b/i,
      /\bfixed\s*deposit\b/i,
      /\bfd\s*book/i,
    ],
  },
  {
    category: "Utilities & Bills",
    patterns: [
      /\bjio\b/i,
      /\bairtel\b/i,
      /\bvi\s*recharge\b/i,
      /\bbsnl\b/i,
      /\brecharge\b/i,
      /\bbroadband\b/i,
      /\bact\s*fibernet\b/i,
      /\bbescom\b/i,
      /\btata\s*power\b/i,
      /\belectricity\b/i,
      /\bnetflix\b/i,
      /\bspotify\b/i,
      /\bprime\b/i,
      /\bwater\s*bill\b/i,
      /\bgas\s*bill\b/i,
    ],
  },
  {
    category: "Groceries & Food",
    patterns: [
      /\bzomato\b/i,
      /\bswiggy\b/i,
      /\bblinkit\b/i,
      /\bzepto\b/i,
      /\binstamart\b/i,
      /\bbigbasket\b/i,
      /\bdmart\b/i,
      /\breliance\s*fresh\b/i,
      /\bgrocery\b/i,
      /\bcafe\b/i,
      /\bcanteen\b/i,
      /\bmess\b/i,
    ],
  },
  {
    category: "Shopping",
    patterns: [
      /\bamazon\b/i,
      /\bflipkart\b/i,
      /\bmyntra\b/i,
      /\bajio\b/i,
      /\bnykaa\b/i,
      /\bmeesho\b/i,
      /\bcroma\b/i,
      /\bdecathlon\b/i,
    ],
  },
  {
    category: "Cash / ATM",
    patterns: [/\batm\b/i, /\bcash\s*wdl\b/i, /\bwithdrawal\b/i],
  },
  {
    category: "Transfers / UPI",
    patterns: [/\bupi\b/i, /\bimps\b/i, /\bneft\b/i],
  },
];

export function categorizeTransaction(
  description: string,
  type: TransactionType
): { category: TransactionCategory; flags: string[] } {
  const rules = type === "CR" ? CREDIT_RULES : DEBIT_RULES;
  for (const rule of rules) {
    if (rule.patterns.some((re) => re.test(description))) {
      return {
        category: rule.category,
        flags: rule.flag ? [rule.flag] : [],
      };
    }
  }
  return {
    category: type === "CR" ? "Inflow / Allowance" : "Miscellaneous",
    flags: [],
  };
}

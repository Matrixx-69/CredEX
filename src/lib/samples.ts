export interface SampleProfile {
  id: string;
  label: string;
  subtitle: string;
  format: "csv" | "aa_json";
  filename: string;
  payload: string;
}

export const SAMPLE_PROFILES: SampleProfile[] = [
  {
    id: "arjun_student_clean",
    label: "Arjun (19, Student + Freelance) — Clean NTC",
    subtitle: "₹18k/mo allowance & freelance · 0 bounces · SIP habit",
    format: "csv",
    filename: "arjun_19_kotak_ntc.csv",
    payload: `Date,Description,Debit,Credit,Balance
2026-09-02,UPI/CR/PAPA ALLOWANCE,,10000,12400
2026-09-04,UPI/DR/PG RENT HOSTEL,6500,,5900
2026-09-06,UPI/DR/JIO PREPAID RECHARGE,299,,5601
2026-09-10,UPI/CR/UPWORK FREELANCE PAYOUT,,8500,14101
2026-09-12,UPI/DR/GROWW SIP MUTUAL FUND,1500,,12601
2026-09-15,UPI/DR/ZOMATO ORDER,420,,12181
2026-09-18,UPI/DR/AMAZON REFUND REVERSAL,,650,12831
2026-09-22,UPI/DR/BLINKIT GROCERY,780,,12051
2026-09-26,UPI/DR/ACT FIBERNET BROADBAND,799,,11252
2026-10-02,UPI/CR/PAPA ALLOWANCE,,10000,21252
2026-10-04,UPI/DR/PG RENT HOSTEL,6500,,14752
2026-10-07,UPI/DR/JIO PREPAID RECHARGE,299,,14453
2026-10-11,UPI/CR/FIVERR GIG PAYOUT,,9200,23653
2026-10-13,UPI/DR/GROWW SIP MUTUAL FUND,1500,,22153
2026-10-18,UPI/DR/SWIGGY INSTAMART,640,,21513
2026-10-22,UPI/DR/AMAZON SHOPPING,1200,,20313
2026-10-26,UPI/DR/ACT FIBERNET BROADBAND,799,,19514
2026-11-02,UPI/CR/PAPA ALLOWANCE,,10000,29514
2026-11-04,UPI/DR/PG RENT HOSTEL,6500,,23014
2026-11-07,UPI/DR/JIO PREPAID RECHARGE,299,,22715
2026-11-12,UPI/CR/UPWORK FREELANCE PAYOUT,,7800,30515
2026-11-14,UPI/DR/GROWW SIP MUTUAL FUND,1500,,29015
2026-11-19,UPI/DR/DMART GROCERY,1150,,27865
2026-11-25,UPI/DR/ACT FIBERNET BROADBAND,799,,27066`,
  },
  {
    id: "rohan_aa_risky",
    label: "Rohan (20, Account Aggregator JSON) — High-Risk NTC",
    subtitle: "Gaming outflows + NACH bounce + low-buffer stress",
    format: "aa_json",
    filename: "rohan_aa_fip_statement.json",
    payload: JSON.stringify(
      {
        Account: {
          maskedAccNumber: "XXXX8812",
          type: "SAVINGS",
          Transactions: {
            Transaction: [
              {
                type: "CREDIT",
                amount: "12000",
                narration: "IMPS/CR/FAMILY ALLOWANCE",
                transactionTimestamp: "2026-09-03T10:15:00Z",
                currentBalance: "12350",
              },
              {
                type: "DEBIT",
                amount: "4500",
                narration: "UPI/DR/DREAM11 FANTASY",
                transactionTimestamp: "2026-09-05T22:10:00Z",
                currentBalance: "7850",
              },
              {
                type: "DEBIT",
                amount: "3200",
                narration: "UPI/DR/SNAPMINT EMI",
                transactionTimestamp: "2026-09-07T09:00:00Z",
                currentBalance: "4650",
              },
              {
                type: "DEBIT",
                amount: "4300",
                narration: "UPI/DR/FLIPKART SHOPPING",
                transactionTimestamp: "2026-09-12T18:20:00Z",
                currentBalance: "350",
              },
              {
                type: "DEBIT",
                amount: "295",
                narration: "NACH RETURN PENALTY CHARGE",
                transactionTimestamp: "2026-09-15T08:00:00Z",
                currentBalance: "55",
              },
              {
                type: "CREDIT",
                amount: "12000",
                narration: "IMPS/CR/FAMILY ALLOWANCE",
                transactionTimestamp: "2026-10-03T11:00:00Z",
                currentBalance: "12055",
              },
              {
                type: "DEBIT",
                amount: "3200",
                narration: "UPI/DR/SNAPMINT EMI",
                transactionTimestamp: "2026-10-07T09:00:00Z",
                currentBalance: "8855",
              },
              {
                type: "DEBIT",
                amount: "5000",
                narration: "UPI/DR/WINZO GAMING",
                transactionTimestamp: "2026-10-10T23:40:00Z",
                currentBalance: "3855",
              },
              {
                type: "DEBIT",
                amount: "3600",
                narration: "ATM/CASH WITHDRAWAL",
                transactionTimestamp: "2026-10-18T14:15:00Z",
                currentBalance: "255",
              },
              {
                type: "DEBIT",
                amount: "295",
                narration: "MIN BAL PENALTY AMB CHARGE",
                transactionTimestamp: "2026-10-28T07:00:00Z",
                currentBalance: "0",
              },
            ],
          },
        },
      },
      null,
      2
    ),
  },
];

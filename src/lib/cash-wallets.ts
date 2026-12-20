/** Named wallets from the cash directory. None of these is a Solana address, and none is Green Dot. */

export type CashWallet = {
  id: string;
  name: string;
  country: string;
  mark: string;
  ink: string;
};

export const CASH_WALLETS: CashWallet[] = [
  { id: "dana", name: "Dana", country: "Indonesia", mark: "Da", ink: "#108ee9" },
  { id: "daviplata", name: "DaviPlata", country: "Colombia", mark: "Dv", ink: "#e10600" },
  { id: "esewa", name: "ESewa", country: "Nepal", mark: "eS", ink: "#60bb46" },
  { id: "etisalat", name: "EtisalatCash", country: "Egypt", mark: "e&", ink: "#e00800" },
  { id: "ezcash", name: "EzCash", country: "Sri Lanka", mark: "ez", ink: "#f5c518" },
  { id: "gcash", name: "GCash", country: "Philippines", mark: "G", ink: "#0070e0" },
  { id: "gopay", name: "GoPay", country: "Indonesia", mark: "Go", ink: "#00aed6" },
  { id: "grabpay", name: "GrabPay", country: "Philippines", mark: "Gr", ink: "#00b14f" },
  { id: "khalti", name: "Khalti", country: "Nepal", mark: "Kh", ink: "#5c2d91" },
  { id: "momo", name: "MoMo", country: "Vietnam", mark: "Mo", ink: "#a50064" },
  { id: "nagad", name: "Nagad", country: "Bangladesh", mark: "Na", ink: "#f15a22" },
  { id: "nequi", name: "Nequi", country: "Colombia", mark: "Nq", ink: "#200020" },
  { id: "orangecash", name: "OrangeCash", country: "Egypt", mark: "Or", ink: "#ff7900" },
  { id: "ovo", name: "Ovo", country: "Indonesia", mark: "Ov", ink: "#4c2a86" },
  { id: "paymaya", name: "PayMaya", country: "Philippines", mark: "Ma", ink: "#111111" },
  { id: "plin", name: "Plin", country: "Peru", mark: "Pl", ink: "#00a3e0" },
  { id: "shopee", name: "Shopee Pay", country: "Indonesia", mark: "Sp", ink: "#ee4d2d" },
  { id: "tng", name: "TNG Wallet", country: "Malaysia", mark: "Tn", ink: "#0055a5" },
  { id: "vodafone", name: "VodafoneCash", country: "Egypt", mark: "Vo", ink: "#e60000" },
  { id: "yape", name: "Yape", country: "Peru", mark: "Ya", ink: "#742282" },
];

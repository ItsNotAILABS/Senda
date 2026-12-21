/** Names the ladder can price today. Each mint returned a live Jupiter price. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cachedJson } from "@/lib/net-cache";
import { geckoGet, geckoMintPrices } from "@/lib/gecko";
import { PRESTOCK_MINTS } from "@/lib/phantom";

export type BoardGroup = "company" | "crypto" | "listed" | "stake";

export type BoardName = { symbol: string; mint: string; group: BoardGroup };

const CRYPTO: BoardName[] = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", group: "crypto" },
  { symbol: "ETH", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", group: "crypto" },
  { symbol: "BTC", mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", group: "crypto" },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", group: "crypto" },
  { symbol: "JLP", mint: "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", group: "crypto" },
  { symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", group: "crypto" },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", group: "crypto" },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", group: "crypto" },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", group: "crypto" },
  { symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", group: "crypto" },
  { symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", group: "crypto" },
  { symbol: "RENDER", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", group: "crypto" },
  { symbol: "PENGU", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", group: "crypto" },
  { symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", group: "crypto" },
  { symbol: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", group: "crypto" },
  { symbol: "USDG", mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", group: "crypto" },
  { symbol: "PYUSD", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", group: "crypto" },
  { symbol: "USDS", mint: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", group: "crypto" },
  { symbol: "cbBTC", mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", group: "crypto" },
  { symbol: "KMNO", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", group: "crypto" },
  { symbol: "PUMP", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", group: "crypto" },
  { symbol: "MET", mint: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL", group: "crypto" },
  { symbol: "W", mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", group: "crypto" },
  { symbol: "LINK", mint: "LinkhB3afbBKb2EQQu7s7umdZceV3wcvAUJhQAfQ23L", group: "crypto" },
  { symbol: "AAVE", mint: "AavE1kKKnesPw4MuRJmJ9jZs9QzEE8CPxQ3ViczUDfc1", group: "crypto" },
  { symbol: "ZEC", mint: "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS", group: "crypto" },
  { symbol: "HYPE", mint: "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g", group: "crypto" },
  { symbol: "POPCAT", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", group: "crypto" },
  { symbol: "MEW", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", group: "crypto" },
  { symbol: "FARTCOIN", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", group: "crypto" },
  { symbol: "TRUMP", mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", group: "crypto" },
  { symbol: "BOME", mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82", group: "crypto" },
  { symbol: "DOGE", mint: "DoGEV7LASBkQbibMc5k5vKnTZoMg423GpJ5QtJEGfm7R", group: "crypto" },
  { symbol: "BNB", mint: "9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa", group: "crypto" },
  { symbol: "AVAX", mint: "KgV1GvrHQmRBY8sHQQeUKwTm2r2h8t4C8qt12Cw1HVE", group: "crypto" },
  { symbol: "SUI", mint: "suifhC9gU1VbJAPYPTBkHJyyyStKGLLYPVDTmPoqbvA", group: "crypto" },
  { symbol: "NEAR", mint: "3ZLekZYq2qkZiSpnSvabjit34tUkjSwD1JFuW9as9wBG", group: "crypto" },
  { symbol: "XRP", mint: "6UpQcMAb5xMzxc7ZfPaVMgx3KqsvKZdT5U718BzD5We2", group: "crypto" },
  { symbol: "EURC", mint: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", group: "crypto" },
  { symbol: "EUROP", mint: "euro5sNHrZC2wu2RoLvy6xxoVMc3Qnd1vjxoWf4MftA", group: "crypto" },
  { symbol: "tGBP", mint: "2zMqyX4AYCk6mgy5UZ2S7zUaLxwERhK5WjqDzkPPbSpW", group: "crypto" },
  { symbol: "XSGD", mint: "71S9cppWipeUEQDFngYwxjoxB6Sz1MUqX72byLsVYJqy", group: "crypto" },
  { symbol: "USDY", mint: "A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6", group: "crypto" },
  { symbol: "USD1", mint: "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", group: "crypto" },
  { symbol: "CASH", mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", group: "crypto" },
  { symbol: "JupUSD", mint: "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD", group: "crypto" },
  { symbol: "VCHF", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", group: "crypto" },
  { symbol: "VGBP", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", group: "crypto" },
  { symbol: "GOLD", mint: "GoLDppdjB1vDTPSGxyMJFqdnj134yH6Prg9eqsGDiw6A", group: "crypto" },
  { symbol: "XAUt", mint: "AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P", group: "crypto" },
  { symbol: "PAXG", mint: "5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW", group: "crypto" },
  { symbol: "DGLD", mint: "dg1dmo6NZNagkwB6EAfUeaco6CFXFLRhb1KCrsqXTVz", group: "crypto" },
  { symbol: "SLV", mint: "iy11ytbSGcUnrjE6Lfv78TFqxKyUESfku1FugS9ondo", group: "crypto" },
  { symbol: "MXNe", mint: "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa", group: "crypto" },
  { symbol: "CETES", mint: "CETES7CKqqKQizuSN6iWQwmTeFRjbJR6Vw2XRKfEDR8f", group: "crypto" },
  { symbol: "MPLX", mint: "METAewgxyPbgwsseH8T16a39CQ5VyVxZi9zXiDPY18m", group: "crypto" },
  { symbol: "ORE", mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp", group: "crypto" },
  { symbol: "SPX", mint: "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr", group: "crypto" },
  { symbol: "VINE", mint: "6AJcP7wuLwmRYLBNbi825wgguaPsWzPBEHcHndpRpump", group: "crypto" },
  { symbol: "USELESS", mint: "Dz9mQ9NzkBcCsuGPFJ3r1bS4wgqKMHBPiVuniW8Mbonk", group: "crypto" },
  { symbol: "BIRB", mint: "G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG", group: "crypto" },
];

const LISTED: BoardName[] = [
  { symbol: "SPYx", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", group: "listed" },
  { symbol: "QQQx", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", group: "listed" },
  { symbol: "SQQQx", mint: "XsSPkcE4GbHiBacr8awTTHpwFBuznazcwEKgdvBCkoz", group: "listed" },
  { symbol: "USOx", mint: "XsXJBom7kFSxA6hc2ArzUwe6o6zyRU1AdHTfvev1HkG", group: "listed" },
  { symbol: "EWZx", mint: "XsvsSHRUz5dAmUGH9jvVnkEZRcLkgo7uJf1VWhSuVLk", group: "listed" },
  { symbol: "EWJx", mint: "XsaXKP7GaPDA3bLwtuFoZ2oGsaukfeS1v2U1xUeqwrp", group: "listed" },
  { symbol: "AAPLx", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", group: "listed" },
  { symbol: "NVDAx", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", group: "listed" },
  { symbol: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", group: "listed" },
  { symbol: "SPCXx", mint: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8", group: "listed" },
  { symbol: "MSFTx", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", group: "listed" },
  { symbol: "AMZNx", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", group: "listed" },
  { symbol: "GOOGLx", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", group: "listed" },
  { symbol: "METAx", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", group: "listed" },
  { symbol: "AMDx", mint: "XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF", group: "listed" },
  { symbol: "NFLXx", mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL", group: "listed" },
  { symbol: "COINx", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", group: "listed" },
  { symbol: "HOODx", mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", group: "listed" },
  { symbol: "PLTRx", mint: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4", group: "listed" },
  { symbol: "CRCLx", mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", group: "listed" },
  { symbol: "MSTRx", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", group: "listed" },
  { symbol: "AVGOx", mint: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo", group: "listed" },
  { symbol: "INTCx", mint: "XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM", group: "listed" },
  { symbol: "IBMx", mint: "XspwhyYPdWVM8XBHZnpS9hgyag9MKjLRyE3tVfmCbSr", group: "listed" },
  { symbol: "JPMx", mint: "XsMAqkcKsUewDrzVkait4e5u4y8REgtyS7jWgCpLV2C", group: "listed" },
  { symbol: "Vx", mint: "XsqgsbXwWogGJsNcVZ3TyVouy2MbTkfCFhCGGGcQZ2p", group: "listed" },
  { symbol: "MAx", mint: "XsApJFV9MAktqnAc6jqzsHVujxkGm9xcSUffaBoYLKC", group: "listed" },
  { symbol: "LLYx", mint: "Xsnuv4omNoHozR6EEW5mXkw8Nrny5rB3jVfLqi6gKMH", group: "listed" },
  { symbol: "UNHx", mint: "XszvaiXGPwvk2nwb3o9C1CX4K6zH8sez11E6uyup6fe", group: "listed" },
  { symbol: "ORCLx", mint: "XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL", group: "listed" },
  { symbol: "UBERx", mint: "XsAsZLF4MmsvS1sDxRMrUz7REjHfwbC9UAMXSRBqgEB", group: "listed" },
  { symbol: "ASMLx", mint: "XshuHQ6o6SVpUNawvnnTMxsZ4tacZsNgVCLorv7TkFq", group: "listed" },
  { symbol: "BACx", mint: "XswsQk4duEQmCbGzfqUUWYmi7pV7xpJ9eEmLHXCaEQP", group: "listed" },
  { symbol: "CVXx", mint: "XsNNMt7WTNA2sV3jrb1NNfNgapxRF5i4i6GcnTRRHts", group: "listed" },
  { symbol: "PGx", mint: "XsYdjDjNUygZ7yGKfQaB6TxLh2gC6RRjzLtLAGJrhzV", group: "listed" },
  { symbol: "WMTx", mint: "Xs151QeqTCiuKtinzfRATnUESM2xTU6V9Wy8Vy538ci", group: "listed" },
  { symbol: "XOMx", mint: "XsaHND8sHyfMfsWPj6kSdd5VwvCayZvjYgKmmcNL5qh", group: "listed" },
  { symbol: "JNJx", mint: "XsGVi5eo1Dh2zUpic4qACcjuWGjNv8GCt3dm5XcX6Dn", group: "listed" },
  { symbol: "PFEx", mint: "XsAtbqkAP1HJxy7hFDeq7ok6yM43DQ9mQ1Rh861X8rw", group: "listed" },
  { symbol: "MRKx", mint: "XsnQnU7AdbRZYe2akqqpibDdXjkieGFfSkbkjX1Sd1X", group: "listed" },
  { symbol: "ABTx", mint: "XsHtf5RpxsQ7jeJ9ivNewouZKJHbPxhPoEy6yYvULr7", group: "listed" },
  { symbol: "AZNx", mint: "Xs3ZFkPYT2BN7qBMqf1j1bfTeTm1rFzEFSsQ1z3wAKU", group: "listed" },
  { symbol: "TMOx", mint: "Xs8drBWy3Sd5QY3aifG9kt9KFs2K3PGZmx7jWrsrk57", group: "listed" },
  { symbol: "CRMx", mint: "XsczbcQ3zfcgAEt9qHQES8pxKAVG5rujPSHQEXi4kaN", group: "listed" },
  { symbol: "NKEx", mint: "XsGYpMvKbVt6ViHqRd7cF3s746dAMFBQWcC49hB9VVP", group: "listed" },
  { symbol: "SBUXx", mint: "Xs9gd8SGbYQn9kkUYQayn46BdqQbvvUshEF6ZpRAzM7", group: "listed" },
  { symbol: "COSTx", mint: "XsiRaD8qZm1P3KViowDYFS8rZ8BYT2g7ZEeyztthRye", group: "listed" },
  { symbol: "PYPLx", mint: "XshWQWYVp5ff8CrAEsGmLVKD47nBWi3Ygn5v8wXK27G", group: "listed" },
  { symbol: "HDx", mint: "XszjVtyhowGjSC5odCqBpW1CtXXwXjYokymrk7fGKD3", group: "listed" },
  { symbol: "BAx", mint: "XsBcnKnZMsPaerLiUQ4eMFy4Fjysot4RugYXYDjiqCP", group: "listed" },
  { symbol: "GEx", mint: "XsfsBjSZoXXKJsxoSt8TyLYsjhBAKFaDPZTCQbFRirP", group: "listed" },
  { symbol: "CATx", mint: "XsRvd1meWQ9kW1SrZPa1jokQqmBoPWWjd6wGTgdp5E6", group: "listed" },
  { symbol: "GMEx", mint: "Xsf9mBktVB9BSU5kf4nHxPq5hCBJ2j2ui3ecFGxPRGc", group: "listed" },
  { symbol: "BLKx", mint: "Xs5ywCCaayf3TFdxFxuJCr25XMoqY6vdfJKkSHE4D6r", group: "listed" },
  { symbol: "MARAx", mint: "XsguBZPkM9BDmxspmWe29EmrYZBv21ENcC27Pqh7grB", group: "listed" },
  { symbol: "SPOTx", mint: "Xss3SfGpiR5nhJYsJ7gdd1qiNGxcsr5NX78rmGBDtND", group: "listed" },
  { symbol: "SHOPx", mint: "XsRN7n3AZDs577pgQSGbrbgznY5T9xERcjr4dK6vHnX", group: "listed" },
  { symbol: "DISx", mint: "Xsg93jDV656ULQ5u9yT2x5DS9b4xGD8aDCtfESSW6Bb", group: "listed" },
  { symbol: "KOx", mint: "XsaBXg8dU5cPM6ehmVctMkVqoiRG2ZjMo1cyBJ3AykQ", group: "listed" },
  { symbol: "PEPx", mint: "Xsv99frTRUeornyvCfvhnDesQDWuvns1M852Pez91vF", group: "listed" },
  { symbol: "GSx", mint: "XsgaUyp4jd1fNBCxgtTKkW64xnnhQcvgaxzsbAq5ZD1", group: "listed" },
  { symbol: "MSx", mint: "XsUucbjDLYbER4WNNffn1eQ9cDnAcFVfLgSZeLHPDZS", group: "listed" },
  { symbol: "Cx", mint: "XsM1FstDXh1pA4uNXzvJdAop9SRJnnRdWt2o8A2mLpN", group: "listed" },
  { symbol: "WFCx", mint: "XspHXejQ3A4VeimAqR1mAkvgTWgpmmoNR5CUhwCqzqr", group: "listed" },
  { symbol: "BRK.Bx", mint: "Xs6B6zawENwAbWVi7w92rjazLuAr5Az59qgWKcNb45x", group: "listed" },
  { symbol: "ARMx", mint: "XswUFSYE5CWsZM3X3yo6e2pZvxcAzx912DonGvgUFka", group: "listed" },
  { symbol: "SMCIx", mint: "XsMxAoJP47FQGLsVUvSS2QfBaHdNsd7DRU6nWRL8RSa", group: "listed" },
  { symbol: "MUx", mint: "XsQLZycSZ7QnBBdBXQaTbQdiUcbRqjNJgyBGAMzhHav", group: "listed" },
  { symbol: "QCOMx", mint: "XsUUG8bjFN2KvzLTpzavvEKdAjMAeLTZiTeAQJ9uhvB", group: "listed" },
  { symbol: "ADBEx", mint: "XsDZMGEU8zadWFCkTtPBoPWYcUX3JHVmghnwf2Mve2q", group: "listed" },
  { symbol: "NOWx", mint: "XsBnEFd2EtpwBRNVfN8qLZcVUnuqXRaGCSEEFChLfxL", group: "listed" },
  { symbol: "SNOWx", mint: "Xs3QCTNpPWTFYRQ9yPv9gsvWKNJGk45UQ1bb1w7xznc", group: "listed" },
  { symbol: "ABBVx", mint: "XswbinNKyPmzTa5CskMbCPvMW6G5CMnZXZEeQSSQoie", group: "listed" },
  { symbol: "NVOx", mint: "XsfAzPzYrYjd4Dpa9BU3cusBsvWfVB9gBcyGC87S57n", group: "listed" },
  { symbol: "MCDx", mint: "XsqE9cRRpzxcGKDXj1BJ7Xmg4GRhZoyY1KpmGSxAWT2", group: "listed" },
  { symbol: "CMGx", mint: "XsR1ktNCRYDoDNxhaSxF6NX2HyT4ACSQBgPRLpXTWmm", group: "listed" },
  { symbol: "Fx", mint: "XsBNJXGu68cBH5hgFxdqZkeh8cMQv32jeEtZtYTYvfS", group: "listed" },
  { symbol: "GMx", mint: "XsSFgHPgZgYNSuz1ttNHNp8zUBBMZGngFcMMfKPK6JQ", group: "listed" },
  { symbol: "DEx", mint: "Xsh3Lt6pLpH65udstiFuZThJ6gyQTL6ryVXtNwEy5zd", group: "listed" },
  { symbol: "HONx", mint: "XsRbLZthfABAPAfumWNEJhPyiKDW6TvDVeAeW7oKqA2", group: "listed" },
  { symbol: "COPx", mint: "Xs58CxmUcgT17reeVV64se747XuRfjsJQnpb8DX9TDq", group: "listed" },
  { symbol: "LINx", mint: "XsSr8anD1hkvNMu8XQiVcmiaTP7XGvYu7Q58LdmtE8Z", group: "listed" },
  { symbol: "TSMx", mint: "XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV", group: "listed" },
  { symbol: "INTUx", mint: "XsfodJMz7SyMNsSgATVDcbuMiQDqQoAiRTL1xuyHNUn", group: "listed" },
  { symbol: "LOWx", mint: "XsixDLxXcKZBcRBddYiPZjB9FJcKMTLd4B7VBeKo3pB", group: "listed" },
  { symbol: "TGTx", mint: "XsjXR5jf4d4GNpJXwLvEBTMwK3ZYro2qZGgvUCzyJrx", group: "listed" },
  { symbol: "AMATx", mint: "XsQZdaWUAGC4R3fgD2N1fupKvJfJq6YM51ccnsLUWFA", group: "listed" },
  { symbol: "LRCXx", mint: "XsSN912SN4Whn2xn59vWZHt1uLbw9WnoNGp5MigmHFf", group: "listed" },
  { symbol: "KLACx", mint: "Xsw2uU1i8tHjbgstUbtt3m6kg7BS7AgG5aj8z7ddmmN", group: "listed" },
  { symbol: "PANWx", mint: "XsQ6NfzzLH8nspjrB9X8R2K64Zz7Tnxqu12juDiMPMW", group: "listed" },
  { symbol: "NETx", mint: "XsR3LAMkzuPP8DnfYaiB2grTWqkBVy286gjJVErK1bi", group: "listed" },
  { symbol: "DDOGx", mint: "XsQJQHNMLiZCBHgJfq2yK95BFraouUdSspv1aD8jCgQ", group: "listed" },
  { symbol: "CMCSAx", mint: "XsvKCaNsxg2GN8jjUmq71qukMJr7Q1c5R2Mk9P8kcS8", group: "listed" },
  { symbol: "CSCOx", mint: "Xsr3pdLQyXvDJBFgpR5nexCEZwXvigb8wbPYp4YoNFf", group: "listed" },
  { symbol: "VZx", mint: "Xs4VKGG8TTan8UN3mC1ufsDMamBtBLE4Ahfkyv2tfuy", group: "listed" },
  { symbol: "SAPx", mint: "XsPk9EwjFtnjhsqjwLpEw3igFjtoTGciePmo5JoxMgJ", group: "listed" },
  { symbol: "SHELx", mint: "XsZY1Ta5ubY2ohQT94HNDNADiHUvyeSQX1RkTV8omx8", group: "listed" },
  { symbol: "BPx", mint: "Xsdj6kUSZo4jUq1bpJ5bh9z4deR1fVY6Fn8e2ySvrkJ", group: "listed" },
  { symbol: "IWMx", mint: "XsbELVbLGBkn7xfMfyYuUipKGt1iRUc2B7pYRvFTFu3", group: "listed" },
  { symbol: "SMHx", mint: "XstuBvLo7soZzj3beCCPonHpR3eUfPNSeQzw35Swons", group: "listed" },
  { symbol: "SOXXx", mint: "XsEsHeiNZf88sABxu74TPuXbQThdaQGdzPVZUBicjtQ", group: "listed" },
  { symbol: "XLEx", mint: "Xs54CrhmpVp6uxZXwgSTegrRH2kShh88XFPzgf4BExu", group: "listed" },
  { symbol: "VTIx", mint: "XsssYEQjzxBCFgvYFFNuhJFBeHNdLWYeUSP8F45cDr9", group: "listed" },
  { symbol: "COFx", mint: "Xstd4ems8vhfGwTngpXCzgnSvJ4oD7E5gExUue2KEZX", group: "listed" },
  { symbol: "BXx", mint: "XsYtTeabUTJnkxWrHZUChwcKpNq6BbqPbWs9ZgLk4Xa", group: "listed" },
  { symbol: "KKRx", mint: "XsTd1xJRAwAddguKdxYPGoS3qhctGsJb1ue4Rm6URFa", group: "listed" },
  { symbol: "APOx", mint: "XsosRSUc3n5pod3YNNyQ7go6811xWYd3YME2uEQohEx", group: "listed" },
  { symbol: "SPGIx", mint: "XsTuW2zaiPbzgrnQ7b4Z99zeULMM7gPxppE61CtpyDj", group: "listed" },
  { symbol: "MCOx", mint: "XseTVygt2sUPQsfYbYVMXzV1AeMRE6Usj9DEWwStMe3", group: "listed" },
  { symbol: "CMEx", mint: "Xsx234fZF5KMZ5catYi7m9P682Pk9TWWHF5jAfYGZJk", group: "listed" },
  { symbol: "ICEx", mint: "XsG6o69zE7mQCeFf6utyMx9Q89cJjGV4vTwi3wFHrkN", group: "listed" },
  { symbol: "NDAQx", mint: "XsLSwcujLXXgCPZWPZKRsksbZrWupPMNKmg6A71g2Ba", group: "listed" },
  { symbol: "RBLXx", mint: "Xss5RAku5EH6UViFdvW7ss9xQjwQLsrs2opPMhb3k43", group: "listed" },
  { symbol: "LULUx", mint: "XsDmtC5EpfzJoCzDN2SJP98xpCsSR2CqdZauJSvHNXT", group: "listed" },
  { symbol: "ABNBx", mint: "XscSc1zjbVizEnhCzzehJ9fzztm3WRKdn9pjmriKDuN", group: "listed" },
  { symbol: "BKNGx", mint: "XseQvfvuDT3KHKiwPNW1gcjfHbFjEMVTV5NJzDdNQmu", group: "listed" },
  { symbol: "MARx", mint: "Xs85zRMSv4KTRqSNjZSFWgEXEyb3esxUBzhTj377DH8", group: "listed" },
  { symbol: "HLTx", mint: "Xs66hB4NftAJmu73aeBc6RXQC4DX4LwU4xvnfsz581r", group: "listed" },
  { symbol: "DALx", mint: "XsQVuhV5fBEb3b8TauFuRimcXSJdVrKqFgQTVqLZiq9", group: "listed" },
  { symbol: "UALx", mint: "XsKq6Ac27X857u18jH8MrWQ3bEA5ZfUSGriawpyu8xw", group: "listed" },
  { symbol: "AALx", mint: "XsrisVGB3qU1p3KGR7fg4JuxHkeCpdPtByJpYLB4pbH", group: "listed" },
  { symbol: "LUVx", mint: "XseRUafvQDXZSddDFpsXQPBNggurszyztkh4TEnvEuM", group: "listed" },
  { symbol: "FDXx", mint: "XsEmsxmtT12GBiqtvTxoNaipTBNEdUs6oq7pwHFHTb7", group: "listed" },
  { symbol: "UPSx", mint: "XsnqNkeDhvaK8C5B3Z4D1ciCupVAgkw1AdS3U2uEn26", group: "listed" },
  { symbol: "CSXx", mint: "XskJzVZDKvqm999PGat2ifznPVmmDXn4Zi1LZ7Y5CVr", group: "listed" },
  { symbol: "NSCx", mint: "Xs4UsCDQKKJqHjidgoZBHUW9emLD4njpLPsYesp4ZpZ", group: "listed" },
  { symbol: "UNPx", mint: "Xsehrw5hHiQ16Vfxxctj8ewUhtRCzbCrBYS278ctAAy", group: "listed" },
  { symbol: "NEEx", mint: "Xs4f5EbxL1bB89N7ADF7smF8fXxifJa3t6SexZufBWA", group: "listed" },
  { symbol: "DUKx", mint: "XswU7kXY6dGgMqpiWW2jKSYVZMsCWv5LKcLaFBgYzPv", group: "listed" },
  { symbol: "SOx", mint: "Xs5nNLYnMuwBTMQ7KnfCgfsDBa9WehDa1EZqzicarZm", group: "listed" },
  { symbol: "AMTx", mint: "XsvYPZkrDDg7259oDv5E76HSmeLWgHPgNEQ44KVbJJU", group: "listed" },
  { symbol: "PLDx", mint: "XsnXCL5FtHLHH1jW5Nknd5BjuazxnnkCAGR6fWPwPJL", group: "listed" },
  { symbol: "EQIXx", mint: "XsBo6pg8N9kk7YnL69NnBBSZBWDkF1gHWjTAXpYuAVo", group: "listed" },
  { symbol: "FCXx", mint: "XsT9Z9BYM5Bp2JAuKVgw1XLdENGyvQwC5C2gAuzeKyY", group: "listed" },
  { symbol: "NEMx", mint: "XssuE11NLek5vAeHNS2Jm8PFvT4PE7dtnpZwasWTGDT", group: "listed" },
  { symbol: "ACNx", mint: "Xs5UJzmCRQ8DWZjskExdSQDnbE6iLkRu2jjrRAB1JSU", group: "listed" },
  { symbol: "ADPx", mint: "XsCBDrb61PyQqTJp7uHhD4vj1MkD5UK6jpxUBbgG7i1", group: "listed" },
  { symbol: "PAYXx", mint: "Xsuo3Vd8T7MVAx3miKJ1beX4sGutzdL3GJsjk1yFbxA", group: "listed" },
  { symbol: "ISRGx", mint: "XsgBcHP3frsQGHr5EoDdoPZMANk52Y4JPg5BYx98NwL", group: "listed" },
  { symbol: "MDTx", mint: "XsDgw22qRLTv5Uwuzn6T63cW69exG41T6gwQhEK22u2", group: "listed" },
  { symbol: "BSXx", mint: "Xs7vm4sZj1LiNLvnxUCyUTuxRMTt4WGJfdbCASTYhN9", group: "listed" },
  { symbol: "CVSx", mint: "XsKWyokwxJfb5aVBfDJYGte4wk2NPMNFo6SivouPeSy", group: "listed" },
  { symbol: "SHWx", mint: "XsfgitU15HiJX9UJN2fhcpbfRr5P8XJXvC1nuJs3jAr", group: "listed" },
  { symbol: "APDx", mint: "XsdeDQyocwoXYq4rvm3eAxN4uDUqww78i9nKLABhp6h", group: "listed" },
  { symbol: "ETNx", mint: "Xs8S5L4HkJpeBWF1J4oyUX6rVwGHmG7GZ7PiChPt7nY", group: "listed" },
  { symbol: "EMRx", mint: "Xskqq9tKh2gc1PBJHf2q6jMgBpt3AojT3HVkWhjoY5h", group: "listed" },
  { symbol: "MMMx", mint: "XsTEo8W2L8JprN57bmJgatDT84z57ReJYizr5f32BfP", group: "listed" },
  { symbol: "PHx", mint: "XskVc7XiWmSqvzbjhA2LqGHQhvBdBNfatfeTpNru6KP", group: "listed" },
  { symbol: "ROKx", mint: "XsnR8Rtrd8yFDGP3g2HwLdGiw58UcXjggXzgkL3pNYz", group: "listed" },
  { symbol: "ITWx", mint: "Xs7NEcjqek7SN135xwSafr721njNVyenBdd7NDG2cYo", group: "listed" },
  { symbol: "SNPSx", mint: "XsfGN1hFHbigfAzUY1nLRjrECm3ohGzVcim5pMqgp9d", group: "listed" },
  { symbol: "CDNSx", mint: "XsrB8RyBpbMWm8zCQutdT2n95BgNj4rJFfxuhHFjk2v", group: "listed" },
  { symbol: "CRWDx", mint: "Xs7xXqkcK7K8urEqGg52SECi79dRp2cEKKuYjUePYDw", group: "listed" },
  { symbol: "ZSx", mint: "Xsb1a2VbaT6rLLq48qcgMQ1iPbs5fW2JZZURBxKfhY6", group: "listed" },
  { symbol: "FTNTx", mint: "XsWrVR5F8eUgoienkVAQLwjvtzEAUoWWcwhcDzu3qRX", group: "listed" },
  { symbol: "TXNx", mint: "XsU4fHhJEFcrwNh4RYuHmWdaoCfsrWKEm4UEs3zTJwH", group: "listed" },
  { symbol: "MRVLx", mint: "XsuxRGDzbLjnJ72v74b7p9VY6N66uYgTCyfwwRjVCJA", group: "listed" },
  { symbol: "APPx", mint: "XsPdAVBi8Zc1xvv53k4JcMrQaEDTgkGqKYeh7AYgPHV", group: "listed" },
  { symbol: "XYZx", mint: "XsDP3d7dBNMVVZT6W5abD9jxZPGbrenPaj322sWn9Ct", group: "listed" },
  { symbol: "CLx", mint: "XsWzjAeMsR9pMX1aKkq7uDKpr11daUHkmjXya15yCqd", group: "listed" },
  { symbol: "KMBx", mint: "XsNnfg6KXzaRsH8PE9T9YEahq3MQpSZ3dQAa4hcL1SN", group: "listed" },
  { symbol: "MDLZx", mint: "Xs3hGRD2NSyUUC1fjK5gKe8hXQgLoqxjR5WtYL1NBbg", group: "listed" },
  { symbol: "PMx", mint: "Xsba6tUnSjDae2VcopDB6FGGDaxRrewFCDa5hKn5vT3", group: "listed" },
  { symbol: "MOx", mint: "XsztStxbbGZE63p8DyD8YCpzyWFJwwy2PNcyaf3cZz8", group: "listed" },
  { symbol: "TJXx", mint: "XsPWZN3FYcrvpEnxrQqogbVZtxpRX9tFomymKw2dWJS", group: "listed" },
  { symbol: "ROSTx", mint: "XsPYJyoTnjc471VCHEERVBVrJ7xuQhDYWddPw6koNVV", group: "listed" },
  { symbol: "DGx", mint: "Xsuex5gGigmPKMs6hsYpHbcg8HwBbBdWkGKub9MQbea", group: "listed" },
  { symbol: "BBYx", mint: "Xsac5qkc4B254kpnb2qneeu6qsNX1fPtACeuNEiXWMR", group: "listed" },
  { symbol: "GDx", mint: "Xsgk6nv6V81zQms4mcvUiEtLDdVueXfWPRCaxayqkSN", group: "listed" },
  { symbol: "NOCx", mint: "Xs1eyZcwrzzYW3hDjfpm7PiJrC9RyFszsHpqfTeUTCE", group: "listed" },
  { symbol: "LHXx", mint: "XssE4tb3kc3f5V5cRL6dsuffP9wDm915W4bAsyNf62A", group: "listed" },
  { symbol: "GLDx", mint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", group: "listed" },
  { symbol: "PPLTx", mint: "Xst6eFD4YT6sz9RLMysN9SyvaZWtraSdVJQGu5ZkAme", group: "listed" },
];

const STAKE: BoardName[] = [
  { symbol: "JitoSOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", group: "stake" },
  { symbol: "JupSOL", mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", group: "stake" },
  { symbol: "mSOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", group: "stake" },
  { symbol: "INF", mint: "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm", group: "stake" },
  { symbol: "bSOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", group: "stake" },
  { symbol: "hSOL", mint: "he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A", group: "stake" },
  { symbol: "dSOL", mint: "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ", group: "stake" },
  { symbol: "PSOL", mint: "pSo1f9nQXWgXibFtKf7NWYxb5enAM4qfP6UJSiXRQfL", group: "stake" },
  { symbol: "bbSOL", mint: "Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B", group: "stake" },
  { symbol: "vSOL", mint: "vSoLxydx6akxyMD9XEcPvGYNGq6Nn66oqVb3UkGkei7", group: "stake" },
  { symbol: "JSOL", mint: "7Q2afV64in6N6SeZsAAB81TJzwDoD6zpqmHkzi9Dcavn", group: "stake" },
  { symbol: "BNSOL", mint: "BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85", group: "stake" },
  { symbol: "bonkSOL", mint: "BonK1YhkXEGLZzwtcvRTip3gAL9nCeQD7ppZBLXhtTs", group: "stake" },
  { symbol: "bpSOL", mint: "BPSoLzmLQn47EP5aa7jmFngRL8KC3TWAeAwXwZD8ip3P", group: "stake" },
  { symbol: "hyloSOL", mint: "hy1oXYgrBW6PVcJ4s6s2FKavRdwgWTXdfE69AxT7kPT", group: "stake" },
];

export const UNIVERSE: BoardName[] = [
  ...PRESTOCK_MINTS.filter(([s]) => s !== "POLYMARKET").map(([symbol, mint]) => ({ symbol, mint, group: "company" as const })),
  ...CRYPTO,
  ...STAKE,
  ...LISTED,
];

export type TapeRow = BoardName & { price: number; change: number; liquidity: number; volume: number; mcap: number; icon?: string };

/** One Jupiter price call for every name on the ladder. */
export const loadTape = createServerFn({ method: "GET" }).handler(async (): Promise<TapeRow[]> => {
  const body = await priced(UNIVERSE.map((n) => n.mint));
  const rows = UNIVERSE.map((n) => toRow(n, body[n.mint] || {})).filter((n) => n.price > 0);
  if (!rows.length) throw new Error("Prices did not come back.");
  return rows;
});

export const loadPulse = createServerFn({ method: "GET" }).handler(async (): Promise<Pulse> => pulse());

export type Pulse = { rows: TapeRow[]; slot: number; ms: number };

let lastPulse: Pulse | null = null;
let pulseAt = 0;
let pulseJob: Promise<Pulse> | null = null;
let lastSlot = 0;

type Quote = { usdPrice?: number; priceChange24h?: number; liquidity?: number; volume?: number; mcap?: number; icon?: string };

const PRICE_FRESH = 6_000;
const PRICE_KEEP = 20_000;
let quoteBook: { at: number; map: Record<string, Quote> } | null = null;
let quoteJob: Promise<Record<string, Quote>> | null = null;

function chunksOf(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
  return chunks;
}

function remembered(ids: string[]): Record<string, Quote> {
  const out: Record<string, Quote> = {};
  const map = quoteBook?.map;
  if (!map) return out;
  for (const id of ids) if (map[id]) out[id] = map[id];
  return out;
}

function keepQuotes(ids: string[], fresh: Record<string, Quote>) {
  const map = { ...(quoteBook?.map || {}) };
  for (const id of ids) {
    const next = fresh[id];
    const prev = map[id];
    if (!next || !(Number(next.usdPrice) > 0)) continue;
    map[id] = {
      usdPrice: next.usdPrice,
      priceChange24h: Number(next.priceChange24h) || Number(prev?.priceChange24h) || 0,
      liquidity: Number(next.liquidity) || Number(prev?.liquidity) || 0,
      volume: Number(next.volume) || Number(prev?.volume) || 0,
      mcap: Number(next.mcap) || Number(prev?.mcap) || 0,
      icon: next.icon || prev?.icon || "",
    };
  }
  quoteBook = { at: Date.now(), map };
}

function paintPulse(rows: TapeRow[]) {
  if (!lastPulse) return;
  const byMint = new Map(rows.map((row) => [row.mint, row]));
  lastPulse = { ...lastPulse, rows: lastPulse.rows.map((row) => byMint.get(row.mint) || row) };
}

/** The price on screen. Asked now, for these mints. Not a number stored in a file. */
export async function liveMarks(ids: string[]): Promise<Record<string, Quote>> {
  const fast = await priceNow(ids);
  const missed = ids.filter((id) => !(Number(fast[id]?.usdPrice) > 0));
  if (!missed.length) return fast;
  const gecko = await geckoMintPrices(missed).catch(() => new Map<string, number>());
  for (const id of missed) {
    const usd = gecko.get(id) || gecko.get(id.toLowerCase()) || 0;
    if (!(usd > 0)) continue;
    fast[id] = { usdPrice: usd, priceChange24h: 0, liquidity: 0, volume: 0, mcap: 0, icon: "" };
  }
  return fast;
}

/** Jupiter's price route, not the search route. Search is only for what this missed. */
async function priceNow(ids: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  await Promise.all(
    chunksOf(ids, 50).map(async (chunk) => {
      try {
        const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${chunk.join(",")}`, 6_000);
        if (!r.ok || !r.body || typeof r.body !== "object") return;
        const body = r.body as Record<string, { usdPrice?: number; priceChange24h?: number; liquidity?: number }>;
        for (const id of chunk) {
          const price = Number(body[id]?.usdPrice) || 0;
          if (!(price > 0)) continue;
          out[id] = { usdPrice: price, priceChange24h: Number(body[id]?.priceChange24h) || 0, liquidity: Number(body[id]?.liquidity) || 0, volume: 0, mcap: 0, icon: "" };
        }
      } catch {
        /* this batch missed */
      }
    }),
  );
  return out;
}

/** Volume, mark change, and the logo. Not on the path that paints the price. */
async function searchQuotes(ids: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  await Promise.all(
    chunksOf(ids, 20).map(async (chunk) => {
      try {
        const r = await cachedJson(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(chunk.join(","))}`, 15_000);
        if (!r.ok || !Array.isArray(r.body)) return;
        for (const raw of r.body as Array<{ id?: string; icon?: string; usdPrice?: number; liquidity?: number; mcap?: number; stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number } }>) {
          const id = raw.id || "";
          const price = Number(raw.usdPrice) || 0;
          if (!chunk.includes(id) || !(price > 0)) continue;
          const icon = typeof raw.icon === "string" && raw.icon.startsWith("https://") ? raw.icon : "";
          out[id] = {
            usdPrice: price,
            priceChange24h: Number(raw.stats24h?.priceChange) || 0,
            liquidity: Number(raw.liquidity) || 0,
            volume: Number(raw.stats24h?.buyVolume || 0) + Number(raw.stats24h?.sellVolume || 0),
            mcap: Number(raw.mcap) || 0,
            icon,
          };
        }
      } catch {
        /* the price already on the book stays */
      }
    }),
  );
  return out;
}

async function fillQuotes(ids: string[]): Promise<Record<string, Quote>> {
  const fast = await priceNow(ids);
  const missed = ids.filter((id) => !(Number(fast[id]?.usdPrice) > 0));
  if (missed.length) Object.assign(fast, await searchQuotes(missed));
  keepQuotes(ids, fast);
  const covered = remembered(ids);
  void searchQuotes(ids).then((extra) => {
    if (!Object.keys(extra).length) return;
    keepQuotes(ids, extra);
    const rows = UNIVERSE.map((n) => {
      const row = quoteBook?.map[n.mint];
      if (!row || !(Number(row.usdPrice) > 0)) return null;
      return toRow(n, row);
    }).filter((row): row is TapeRow => !!row);
    if (rows.length) paintPulse(rows);
  }).catch(() => undefined);
  return covered;
}

async function priced(ids: string[]): Promise<Record<string, Quote>> {
  const age = quoteBook ? Date.now() - quoteBook.at : Infinity;
  const covered = !!quoteBook && ids.every((id) => Number(quoteBook?.map[id]?.usdPrice) > 0);
  if (covered && age < PRICE_FRESH) return remembered(ids);
  if (covered && age < PRICE_KEEP) {
    void fillQuotes(ids);
    return remembered(ids);
  }
  if (quoteJob) return quoteJob;
  quoteJob = fillQuotes(ids).finally(() => {
    quoteJob = null;
  });
  return quoteJob;
}

function houseIcon(symbol: string, mint: string, remote: string): string {
  if (remote.startsWith("https://") || remote.startsWith("/")) return remote;
  const key = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const brand: Record<string, string> = {
    OPENAI: "/logos/openai.png",
    ANTHROPIC: "/logos/anthropic.png",
    SPACEX: "/logos/spacex.png",
    SPCX: "/logos/spacex.png",
    ANDURIL: "/logos/anduril.png",
    NEURALINK: "/logos/neuralink.png",
    FIGUREAI: "/logos/figureai.png",
    KALSHI: "/logos/kalshi.png",
    XAI: "/logos/xai.png",
    POLYMARKET: "/logos/polymarket.png",
  };
  if (brand[key]) return brand[key];
  const hit = symbol.trim().match(/^([A-Za-z]{1,5})x$/);
  if (hit) return hit[1].toUpperCase() === "SPCX" ? "/logos/spacex.png" : `https://assets.parqet.com/logos/symbol/${hit[1].toUpperCase()}`;
  if (mint.startsWith("Xs") || mint.startsWith("Pre") || mint.length < 32) return "";
  return `https://cdn.jsdelivr.net/gh/solana-labs/token-list@main/assets/mainnet/${mint}/logo.png`;
}

function toRow(n: BoardName, row: Quote): TapeRow {
  const icon = houseIcon(n.symbol, n.mint, row.icon || "");
  return { ...n, price: Number(row.usdPrice) || 0, change: Number(row.priceChange24h) || 0, liquidity: Number(row.liquidity) || 0, volume: Number(row.volume) || 0, mcap: Number(row.mcap) || 0, icon };
}

function pullSlot() {
  void fetch("https://solana-rpc.publicnode.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSlot", params: [{ commitment: "processed" }] }),
    signal: AbortSignal.timeout(4_000),
  })
    .then(async (r) => {
      const j = (await r.json()) as { result?: number };
      const slot = Number(j.result) || 0;
      if (slot > 0) lastSlot = slot;
    })
    .catch(() => undefined);
}

async function buildPulse(): Promise<Pulse> {
  const t0 = Date.now();
  const price = await priced(UNIVERSE.map((n) => n.mint));
  pullSlot();
  const fresh = UNIVERSE.map((n) => toRow(n, price[n.mint] || {})).filter((n) => n.price > 0);
  const prior = new Map((lastPulse?.rows || []).map((row) => [row.mint, row]));
  for (const row of fresh) prior.set(row.mint, row);
  const rows = [...prior.values()];
  if (!rows.length && lastPulse) return lastPulse;
  const next = { rows, slot: lastSlot, ms: Date.now() - t0 };
  if (rows.length) {
    lastPulse = next;
    pulseAt = Date.now();
  }
  return next;
}

async function pulse(): Promise<Pulse> {
  const age = pulseAt ? Date.now() - pulseAt : Infinity;
  if (lastPulse && age < PRICE_FRESH) return lastPulse;
  if (lastPulse && age < PRICE_KEEP) {
    if (!pulseJob) pulseJob = buildPulse().finally(() => { pulseJob = null; });
    return lastPulse;
  }
  if (pulseJob) return pulseJob;
  pulseJob = buildPulse().finally(() => { pulseJob = null; });
  return pulseJob;
}

const SPOT: Record<string, string> = {
  So11111111111111111111111111111111111111112: "solana",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": "bitcoin",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": "ethereum",
  "5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW": "pax-gold",
};
const EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
const MXNE = "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa";

async function spotFallback(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const names = [...new Set(ids.map((id) => SPOT[id]).filter(Boolean))];
  if (names.length) {
    const r = await geckoGet(`/simple/price?ids=${names.join(",")}&vs_currencies=usd`, 20_000);
    if (r.ok) {
      const body = r.body as Record<string, { usd?: number }>;
      for (const id of ids) {
        const px = Number(body[SPOT[id] || ""]?.usd);
        if (px > 0) out.set(id, px);
      }
    }
  }
  if (ids.includes(EURC) || ids.includes(MXNE)) {
    const r = await cachedJson("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN", 60_000);
    if (r.ok) {
      const rates = (r.body as { rates?: { EUR?: number; MXN?: number } }).rates || {};
      if (rates.EUR && rates.EUR > 0) out.set(EURC, 1 / rates.EUR);
      if (rates.MXN && rates.MXN > 0) out.set(MXNE, 1 / rates.MXN);
    }
  }
  return out;
}

/** Prices for mints this wallet holds that are not already on the ladder. */
export const priceMints = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ ids: z.array(z.string().min(32).max(48)).max(40) }).parse(input))
  .handler(async ({ data }): Promise<Array<{ mint: string; price: number }>> => {
    if (!data.ids.length) return [];
    const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${data.ids.join(",")}`, 15_000);
    const body = r.ok ? (r.body as Record<string, { usdPrice?: number }>) : {};
    const missing = data.ids.filter((mint) => !(Number(body[mint]?.usdPrice) > 0));
    const byMint = missing.length ? await geckoMintPrices(missing) : new Map<string, number>();
    const still = missing.filter((mint) => !(byMint.get(mint) && (byMint.get(mint) || 0) > 0));
    const fallback = still.length ? await spotFallback(still) : new Map<string, number>();
    return data.ids.map((mint) => ({ mint, price: Number(body[mint]?.usdPrice) || byMint.get(mint) || fallback.get(mint) || 0 }));
  });


/** Jupiter-swappable Solana mints. No mint here means it is not offered on Swap. */

import { BACKPACK } from "@/lib/backpack";
import { BOOK } from "@/lib/sol-books";
import { STABLES } from "@/lib/stables";
import { PRESTOCK_MINTS } from "@/lib/phantom";

export type SwapGroup = "Cash" | "DeFi" | "Memes" | "Staked" | "Stocks" | "Metals" | "FX" | "Commodities" | "PreStocks";

export type SwapCoin = {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  group: SwapGroup;
};

const SOL = "So11111111111111111111111111111111111111112";

const EXTRA: SwapCoin[] = [
  { symbol: "CASH", name: "Phantom Cash", mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", decimals: 6, group: "Cash" },
  { symbol: "SOL", name: "Solana", mint: SOL, decimals: 9, group: "Cash" },
  { symbol: "USDS", name: "Sky dollar", mint: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", decimals: 6, group: "Cash" },
  { symbol: "JupUSD", name: "Jupiter dollar", mint: "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD", decimals: 6, group: "Cash" },
  { symbol: "WBTC", name: "Bitcoin", mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", decimals: 8, group: "DeFi" },
  { symbol: "cbBTC", name: "Coinbase Bitcoin", mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", decimals: 8, group: "DeFi" },
  { symbol: "ETH", name: "Ether", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", decimals: 8, group: "DeFi" },
  { symbol: "wXRP", name: "XRP", mint: "6UpQcMAb5xMzxc7ZfPaVMgx3KqsvKZdT5U718BzD5We2", decimals: 6, group: "DeFi" },
  { symbol: "LINK", name: "Chainlink", mint: "LinkhB3afbBKb2EQQu7s7umdZceV3wcvAUJhQAfQ23L", decimals: 6, group: "DeFi" },
  { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", decimals: 6, group: "DeFi" },
  { symbol: "JLP", name: "Jupiter LP", mint: "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", decimals: 6, group: "DeFi" },
  { symbol: "PYTH", name: "Pyth", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", decimals: 6, group: "DeFi" },
  { symbol: "RAY", name: "Raydium", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", decimals: 6, group: "DeFi" },
  { symbol: "ORCA", name: "Orca", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", decimals: 6, group: "DeFi" },
  { symbol: "JTO", name: "Jito", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", decimals: 9, group: "DeFi" },
  { symbol: "KMNO", name: "Kamino", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", decimals: 6, group: "DeFi" },
  { symbol: "PUMP", name: "Pump", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", decimals: 6, group: "DeFi" },
  { symbol: "MET", name: "Meteora", mint: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL", decimals: 6, group: "DeFi" },
  { symbol: "W", name: "Wormhole", mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", decimals: 6, group: "DeFi" },
  { symbol: "RENDER", name: "Render", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", decimals: 8, group: "DeFi" },
  { symbol: "AAVE", name: "Aave", mint: "AavE1kKKnesPw4MuRJmJ9jZs9QzEE8CPxQ3ViczUDfc1", decimals: 8, group: "DeFi" },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5, group: "Memes" },
  { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", decimals: 6, group: "Memes" },
  { symbol: "PENGU", name: "Pudgy Penguins", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", decimals: 6, group: "Memes" },
  { symbol: "POPCAT", name: "Popcat", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", decimals: 9, group: "Memes" },
  { symbol: "MEW", name: "cat in a dogs world", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", decimals: 5, group: "Memes" },
  { symbol: "FARTCOIN", name: "Fartcoin", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", decimals: 6, group: "Memes" },
  { symbol: "TRUMP", name: "Official Trump", mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", decimals: 6, group: "Memes" },
  { symbol: "JitoSOL", name: "Jito staked SOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", decimals: 9, group: "Staked" },
  { symbol: "JupSOL", name: "Jupiter staked SOL", mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", decimals: 9, group: "Staked" },
  { symbol: "mSOL", name: "Marinade SOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", decimals: 9, group: "Staked" },
  { symbol: "INF", name: "Sanctum Infinity", mint: "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm", decimals: 9, group: "Staked" },
  { symbol: "bSOL", name: "Blaze SOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", decimals: 9, group: "Staked" },
  { symbol: "SPYx", name: "S&P 500 xStock", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", decimals: 8, group: "Stocks" },
  { symbol: "QQQx", name: "Nasdaq xStock", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", decimals: 8, group: "Stocks" },
  { symbol: "NVDAx", name: "NVIDIA xStock", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", decimals: 8, group: "Stocks" },
  { symbol: "AAPLx", name: "Apple xStock", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", decimals: 8, group: "Stocks" },
  { symbol: "TSLAx", name: "Tesla xStock", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8, group: "Stocks" },
  { symbol: "MSFTx", name: "Microsoft xStock", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", decimals: 8, group: "Stocks" },
  { symbol: "AMZNx", name: "Amazon xStock", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", decimals: 8, group: "Stocks" },
  { symbol: "METAx", name: "Meta xStock", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", decimals: 8, group: "Stocks" },
  { symbol: "MSTRx", name: "MicroStrategy xStock", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", decimals: 8, group: "Stocks" },
  { symbol: "GOOGL", name: "Alphabet", mint: "GooGLMvZtJZXHdNZy95RUrAMCCKxV6ghK3qE5ddBgVm5", decimals: 6, group: "Stocks" },
  { symbol: "AMDx", name: "AMD xStock", mint: "XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF", decimals: 8, group: "Stocks" },
  { symbol: "AVGOx", name: "Broadcom xStock", mint: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo", decimals: 8, group: "Stocks" },
  { symbol: "NFLXx", name: "Netflix xStock", mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL", decimals: 8, group: "Stocks" },
  { symbol: "COINx", name: "Coinbase xStock", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", decimals: 8, group: "Stocks" },
  { symbol: "HOODx", name: "Robinhood xStock", mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", decimals: 8, group: "Stocks" },
  { symbol: "PLTRx", name: "Palantir xStock", mint: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4", decimals: 8, group: "Stocks" },
  { symbol: "VCHF", name: "Swiss franc", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", decimals: 6, group: "FX" },
  { symbol: "VGBP", name: "Pound", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", decimals: 6, group: "FX" },
  { symbol: "CRCLx", name: "Circle xStock", mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", decimals: 8, group: "Stocks" },
  { symbol: "SQQQx", name: "Short Nasdaq xStock", mint: "XsSPkcE4GbHiBacr8awTTHpwFBuznazcwEKgdvBCkoz", decimals: 8, group: "Stocks" },
  { symbol: "USOx", name: "Oil xStock", mint: "XsXJBom7kFSxA6hc2ArzUwe6o6zyRU1AdHTfvev1HkG", decimals: 8, group: "Stocks" },
  { symbol: "EWZx", name: "Brazil xStock", mint: "XsvsSHRUz5dAmUGH9jvVnkEZRcLkgo7uJf1VWhSuVLk", decimals: 8, group: "Stocks" },
  { symbol: "EWJx", name: "Japan xStock", mint: "XsaXKP7GaPDA3bLwtuFoZ2oGsaukfeS1v2U1xUeqwrp", decimals: 8, group: "Stocks" },
  { symbol: "SPCXx", name: "SpaceX xStock", mint: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8", decimals: 8, group: "Stocks" },
  { symbol: "hSOL", name: "Helius staked SOL", mint: "he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A", decimals: 9, group: "Staked" },
  { symbol: "dSOL", name: "Drift staked SOL", mint: "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ", decimals: 9, group: "Staked" },
  { symbol: "PSOL", name: "Phantom staked SOL", mint: "pSo1f9nQXWgXibFtKf7NWYxb5enAM4qfP6UJSiXRQfL", decimals: 9, group: "Staked" },
  { symbol: "bbSOL", name: "Bybit staked SOL", mint: "Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B", decimals: 9, group: "Staked" },
  { symbol: "vSOL", name: "The Vault staked SOL", mint: "vSoLxydx6akxyMD9XEcPvGYNGq6Nn66oqVb3UkGkei7", decimals: 9, group: "Staked" },
  { symbol: "JSOL", name: "JPool staked SOL", mint: "7Q2afV64in6N6SeZsAAB81TJzwDoD6zpqmHkzi9Dcavn", decimals: 9, group: "Staked" },
  { symbol: "BNSOL", name: "Binance staked SOL", mint: "BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85", decimals: 9, group: "Staked" },
  { symbol: "bonkSOL", name: "Bonk staked SOL", mint: "BonK1YhkXEGLZzwtcvRTip3gAL9nCeQD7ppZBLXhtTs", decimals: 9, group: "Staked" },
  { symbol: "bpSOL", name: "Backpack staked SOL", mint: "BPSoLzmLQn47EP5aa7jmFngRL8KC3TWAeAwXwZD8ip3P", decimals: 9, group: "Staked" },
  { symbol: "hyloSOL", name: "Hylo staked SOL", mint: "hy1oXYgrBW6PVcJ4s6s2FKavRdwgWTXdfE69AxT7kPT", decimals: 9, group: "Staked" },
  { symbol: "ZEC", name: "Zcash", mint: "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS", decimals: 8, group: "DeFi" },
  { symbol: "HYPE", name: "Hyperliquid", mint: "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g", decimals: 9, group: "DeFi" },
  { symbol: "MPLX", name: "Metaplex", mint: "METAewgxyPbgwsseH8T16a39CQ5VyVxZi9zXiDPY18m", decimals: 6, group: "DeFi" },
  { symbol: "META", name: "MetaDAO", mint: "METAwkXcqyXKy1AtsSgJ8JiUHwGCafnZL38n3vYmeta", decimals: 6, group: "DeFi" },
  { symbol: "BP", name: "Backpack", mint: "BPxxfRCXkUVhig4HS1Lh7kZqV6SPJhzfEk4x6fVBjPCy", decimals: 9, group: "DeFi" },
  { symbol: "BOME", name: "Book of Meme", mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82", decimals: 6, group: "Memes" },
  { symbol: "USELESS", name: "Useless", mint: "Dz9mQ9NzkBcCsuGPFJ3r1bS4wgqKMHBPiVuniW8Mbonk", decimals: 6, group: "Memes" },
  { symbol: "arc", name: "AI Rig Complex", mint: "61V8vBaqAGMpgDQi4JcAwo1dmBGHsyhzodcPqnEVpump", decimals: 6, group: "Memes" },
  { symbol: "pippin", name: "Pippin", mint: "Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump", decimals: 6, group: "Memes" },
  { symbol: "VINE", name: "Vine", mint: "6AJcP7wuLwmRYLBNbi825wgguaPsWzPBEHcHndpRpump", decimals: 6, group: "Memes" },
  { symbol: "BIRB", name: "Moonbirds", mint: "G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG", decimals: 6, group: "Memes" },
  { symbol: "SPX", name: "SPX6900", mint: "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr", decimals: 8, group: "Memes" },
  { symbol: "ORE", name: "ORE", mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp", decimals: 11, group: "DeFi" },
  { symbol: "GOOGLx", name: "Alphabet xStock", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", decimals: 8, group: "Stocks" },
  { symbol: "MCDx", name: "McDonald's xStock", mint: "XsqE9cRRpzxcGKDXj1BJ7Xmg4GRhZoyY1KpmGSxAWT2", decimals: 8, group: "Stocks" },
  { symbol: "BRK.Bx", name: "Berkshire xStock", mint: "Xs6B6zawENwAbWVi7w92rjazLuAr5Az59qgWKcNb45x", decimals: 8, group: "Stocks" },
  { symbol: "DISx", name: "Disney xStock", mint: "Xsg93jDV656ULQ5u9yT2x5DS9b4xGD8aDCtfESSW6Bb", decimals: 8, group: "Stocks" },
  { symbol: "KOx", name: "Coca-Cola xStock", mint: "XsaBXg8dU5cPM6ehmVctMkVqoiRG2ZjMo1cyBJ3AykQ", decimals: 8, group: "Stocks" },
  { symbol: "PEPx", name: "PepsiCo xStock", mint: "Xsv99frTRUeornyvCfvhnDesQDWuvns1M852Pez91vF", decimals: 8, group: "Stocks" },
  { symbol: "GSx", name: "Goldman Sachs xStock", mint: "XsgaUyp4jd1fNBCxgtTKkW64xnnhQcvgaxzsbAq5ZD1", decimals: 8, group: "Stocks" },
  { symbol: "MSx", name: "Morgan Stanley xStock", mint: "XsUucbjDLYbER4WNNffn1eQ9cDnAcFVfLgSZeLHPDZS", decimals: 8, group: "Stocks" },
  { symbol: "Cx", name: "Citigroup xStock", mint: "XsM1FstDXh1pA4uNXzvJdAop9SRJnnRdWt2o8A2mLpN", decimals: 8, group: "Stocks" },
  { symbol: "WFCx", name: "Wells Fargo xStock", mint: "XspHXejQ3A4VeimAqR1mAkvgTWgpmmoNR5CUhwCqzqr", decimals: 8, group: "Stocks" },
  { symbol: "ARMx", name: "ARM xStock", mint: "XswUFSYE5CWsZM3X3yo6e2pZvxcAzx912DonGvgUFka", decimals: 8, group: "Stocks" },
  { symbol: "SMCIx", name: "Super Micro xStock", mint: "XsMxAoJP47FQGLsVUvSS2QfBaHdNsd7DRU6nWRL8RSa", decimals: 8, group: "Stocks" },
  { symbol: "MUx", name: "Micron xStock", mint: "XsQLZycSZ7QnBBdBXQaTbQdiUcbRqjNJgyBGAMzhHav", decimals: 8, group: "Stocks" },
  { symbol: "QCOMx", name: "Qualcomm xStock", mint: "XsUUG8bjFN2KvzLTpzavvEKdAjMAeLTZiTeAQJ9uhvB", decimals: 8, group: "Stocks" },
  { symbol: "ADBEx", name: "Adobe xStock", mint: "XsDZMGEU8zadWFCkTtPBoPWYcUX3JHVmghnwf2Mve2q", decimals: 8, group: "Stocks" },
  { symbol: "NOWx", name: "ServiceNow xStock", mint: "XsBnEFd2EtpwBRNVfN8qLZcVUnuqXRaGCSEEFChLfxL", decimals: 8, group: "Stocks" },
  { symbol: "SNOWx", name: "Snowflake xStock", mint: "Xs3QCTNpPWTFYRQ9yPv9gsvWKNJGk45UQ1bb1w7xznc", decimals: 8, group: "Stocks" },
  { symbol: "ABBVx", name: "AbbVie xStock", mint: "XswbinNKyPmzTa5CskMbCPvMW6G5CMnZXZEeQSSQoie", decimals: 8, group: "Stocks" },
  { symbol: "NVOx", name: "Novo Nordisk xStock", mint: "XsfAzPzYrYjd4Dpa9BU3cusBsvWfVB9gBcyGC87S57n", decimals: 8, group: "Stocks" },
  { symbol: "CMGx", name: "Chipotle xStock", mint: "XsR1ktNCRYDoDNxhaSxF6NX2HyT4ACSQBgPRLpXTWmm", decimals: 8, group: "Stocks" },
  { symbol: "Fx", name: "Ford xStock", mint: "XsBNJXGu68cBH5hgFxdqZkeh8cMQv32jeEtZtYTYvfS", decimals: 8, group: "Stocks" },
  { symbol: "GMx", name: "General Motors xStock", mint: "XsSFgHPgZgYNSuz1ttNHNp8zUBBMZGngFcMMfKPK6JQ", decimals: 8, group: "Stocks" },
  { symbol: "DEx", name: "Deere xStock", mint: "Xsh3Lt6pLpH65udstiFuZThJ6gyQTL6ryVXtNwEy5zd", decimals: 8, group: "Stocks" },
  { symbol: "HONx", name: "Honeywell xStock", mint: "XsRbLZthfABAPAfumWNEJhPyiKDW6TvDVeAeW7oKqA2", decimals: 8, group: "Stocks" },
  { symbol: "COPx", name: "ConocoPhillips xStock", mint: "Xs58CxmUcgT17reeVV64se747XuRfjsJQnpb8DX9TDq", decimals: 8, group: "Stocks" },
  { symbol: "LINx", name: "Linde xStock", mint: "XsSr8anD1hkvNMu8XQiVcmiaTP7XGvYu7Q58LdmtE8Z", decimals: 8, group: "Stocks" },
  { symbol: "TSMx", name: "TSMC xStock", mint: "XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV", decimals: 8, group: "Stocks" },
  { symbol: "INTUx", name: "Intuit xStock", mint: "XsfodJMz7SyMNsSgATVDcbuMiQDqQoAiRTL1xuyHNUn", decimals: 8, group: "Stocks" },
  { symbol: "LOWx", name: "Lowe's xStock", mint: "XsixDLxXcKZBcRBddYiPZjB9FJcKMTLd4B7VBeKo3pB", decimals: 8, group: "Stocks" },
  { symbol: "TGTx", name: "Target xStock", mint: "XsjXR5jf4d4GNpJXwLvEBTMwK3ZYro2qZGgvUCzyJrx", decimals: 8, group: "Stocks" },
  { symbol: "AMATx", name: "Applied Materials xStock", mint: "XsQZdaWUAGC4R3fgD2N1fupKvJfJq6YM51ccnsLUWFA", decimals: 8, group: "Stocks" },
  { symbol: "LRCXx", name: "Lam Research xStock", mint: "XsSN912SN4Whn2xn59vWZHt1uLbw9WnoNGp5MigmHFf", decimals: 8, group: "Stocks" },
  { symbol: "KLACx", name: "KLA xStock", mint: "Xsw2uU1i8tHjbgstUbtt3m6kg7BS7AgG5aj8z7ddmmN", decimals: 8, group: "Stocks" },
  { symbol: "PANWx", name: "Palo Alto xStock", mint: "XsQ6NfzzLH8nspjrB9X8R2K64Zz7Tnxqu12juDiMPMW", decimals: 8, group: "Stocks" },
  { symbol: "NETx", name: "Cloudflare xStock", mint: "XsR3LAMkzuPP8DnfYaiB2grTWqkBVy286gjJVErK1bi", decimals: 8, group: "Stocks" },
  { symbol: "DDOGx", name: "Datadog xStock", mint: "XsQJQHNMLiZCBHgJfq2yK95BFraouUdSspv1aD8jCgQ", decimals: 8, group: "Stocks" },
  { symbol: "CMCSAx", name: "Comcast xStock", mint: "XsvKCaNsxg2GN8jjUmq71qukMJr7Q1c5R2Mk9P8kcS8", decimals: 8, group: "Stocks" },
  { symbol: "CSCOx", name: "Cisco xStock", mint: "Xsr3pdLQyXvDJBFgpR5nexCEZwXvigb8wbPYp4YoNFf", decimals: 8, group: "Stocks" },
  { symbol: "VZx", name: "Verizon xStock", mint: "Xs4VKGG8TTan8UN3mC1ufsDMamBtBLE4Ahfkyv2tfuy", decimals: 8, group: "Stocks" },
  { symbol: "SAPx", name: "SAP xStock", mint: "XsPk9EwjFtnjhsqjwLpEw3igFjtoTGciePmo5JoxMgJ", decimals: 8, group: "Stocks" },
  { symbol: "SHELx", name: "Shell xStock", mint: "XsZY1Ta5ubY2ohQT94HNDNADiHUvyeSQX1RkTV8omx8", decimals: 8, group: "Stocks" },
  { symbol: "BPx", name: "BP xStock", mint: "Xsdj6kUSZo4jUq1bpJ5bh9z4deR1fVY6Fn8e2ySvrkJ", decimals: 8, group: "Stocks" },
  { symbol: "IWMx", name: "Russell 2000 xStock", mint: "XsbELVbLGBkn7xfMfyYuUipKGt1iRUc2B7pYRvFTFu3", decimals: 8, group: "Stocks" },
  { symbol: "SMHx", name: "Semiconductor ETF xStock", mint: "XstuBvLo7soZzj3beCCPonHpR3eUfPNSeQzw35Swons", decimals: 8, group: "Stocks" },
  { symbol: "SOXXx", name: "iShares Semiconductor xStock", mint: "XsEsHeiNZf88sABxu74TPuXbQThdaQGdzPVZUBicjtQ", decimals: 8, group: "Stocks" },
  { symbol: "XLEx", name: "Energy sector xStock", mint: "Xs54CrhmpVp6uxZXwgSTegrRH2kShh88XFPzgf4BExu", decimals: 8, group: "Stocks" },
  { symbol: "VTIx", name: "Vanguard xStock", mint: "XsssYEQjzxBCFgvYFFNuhJFBeHNdLWYeUSP8F45cDr9", decimals: 8, group: "Stocks" },
  { symbol: "COFx", name: "Capital One xStock", mint: "Xstd4ems8vhfGwTngpXCzgnSvJ4oD7E5gExUue2KEZX", decimals: 8, group: "Stocks" },
  { symbol: "BXx", name: "Blackstone xStock", mint: "XsYtTeabUTJnkxWrHZUChwcKpNq6BbqPbWs9ZgLk4Xa", decimals: 8, group: "Stocks" },
  { symbol: "KKRx", name: "KKR xStock", mint: "XsTd1xJRAwAddguKdxYPGoS3qhctGsJb1ue4Rm6URFa", decimals: 8, group: "Stocks" },
  { symbol: "APOx", name: "Apollo xStock", mint: "XsosRSUc3n5pod3YNNyQ7go6811xWYd3YME2uEQohEx", decimals: 8, group: "Stocks" },
  { symbol: "SPGIx", name: "S&P Global xStock", mint: "XsTuW2zaiPbzgrnQ7b4Z99zeULMM7gPxppE61CtpyDj", decimals: 8, group: "Stocks" },
  { symbol: "MCOx", name: "Moody's xStock", mint: "XseTVygt2sUPQsfYbYVMXzV1AeMRE6Usj9DEWwStMe3", decimals: 8, group: "Stocks" },
  { symbol: "CMEx", name: "CME xStock", mint: "Xsx234fZF5KMZ5catYi7m9P682Pk9TWWHF5jAfYGZJk", decimals: 8, group: "Stocks" },
  { symbol: "ICEx", name: "ICE xStock", mint: "XsG6o69zE7mQCeFf6utyMx9Q89cJjGV4vTwi3wFHrkN", decimals: 8, group: "Stocks" },
  { symbol: "NDAQx", name: "Nasdaq xStock", mint: "XsLSwcujLXXgCPZWPZKRsksbZrWupPMNKmg6A71g2Ba", decimals: 8, group: "Stocks" },
  { symbol: "RBLXx", name: "Roblox xStock", mint: "Xss5RAku5EH6UViFdvW7ss9xQjwQLsrs2opPMhb3k43", decimals: 8, group: "Stocks" },
  { symbol: "LULUx", name: "lululemon xStock", mint: "XsDmtC5EpfzJoCzDN2SJP98xpCsSR2CqdZauJSvHNXT", decimals: 8, group: "Stocks" },
  { symbol: "ABNBx", name: "Airbnb xStock", mint: "XscSc1zjbVizEnhCzzehJ9fzztm3WRKdn9pjmriKDuN", decimals: 8, group: "Stocks" },
  { symbol: "BKNGx", name: "Booking xStock", mint: "XseQvfvuDT3KHKiwPNW1gcjfHbFjEMVTV5NJzDdNQmu", decimals: 8, group: "Stocks" },
  { symbol: "MARx", name: "Marriott xStock", mint: "Xs85zRMSv4KTRqSNjZSFWgEXEyb3esxUBzhTj377DH8", decimals: 8, group: "Stocks" },
  { symbol: "HLTx", name: "Hilton xStock", mint: "Xs66hB4NftAJmu73aeBc6RXQC4DX4LwU4xvnfsz581r", decimals: 8, group: "Stocks" },
  { symbol: "DALx", name: "Delta xStock", mint: "XsQVuhV5fBEb3b8TauFuRimcXSJdVrKqFgQTVqLZiq9", decimals: 8, group: "Stocks" },
  { symbol: "UALx", name: "United Airlines xStock", mint: "XsKq6Ac27X857u18jH8MrWQ3bEA5ZfUSGriawpyu8xw", decimals: 8, group: "Stocks" },
  { symbol: "AALx", name: "American Airlines xStock", mint: "XsrisVGB3qU1p3KGR7fg4JuxHkeCpdPtByJpYLB4pbH", decimals: 8, group: "Stocks" },
  { symbol: "LUVx", name: "Southwest xStock", mint: "XseRUafvQDXZSddDFpsXQPBNggurszyztkh4TEnvEuM", decimals: 8, group: "Stocks" },
  { symbol: "FDXx", name: "FedEx xStock", mint: "XsEmsxmtT12GBiqtvTxoNaipTBNEdUs6oq7pwHFHTb7", decimals: 8, group: "Stocks" },
  { symbol: "UPSx", name: "UPS xStock", mint: "XsnqNkeDhvaK8C5B3Z4D1ciCupVAgkw1AdS3U2uEn26", decimals: 8, group: "Stocks" },
  { symbol: "CSXx", name: "CSX xStock", mint: "XskJzVZDKvqm999PGat2ifznPVmmDXn4Zi1LZ7Y5CVr", decimals: 8, group: "Stocks" },
  { symbol: "NSCx", name: "Norfolk Southern xStock", mint: "Xs4UsCDQKKJqHjidgoZBHUW9emLD4njpLPsYesp4ZpZ", decimals: 8, group: "Stocks" },
  { symbol: "UNPx", name: "Union Pacific xStock", mint: "Xsehrw5hHiQ16Vfxxctj8ewUhtRCzbCrBYS278ctAAy", decimals: 8, group: "Stocks" },
  { symbol: "NEEx", name: "NextEra xStock", mint: "Xs4f5EbxL1bB89N7ADF7smF8fXxifJa3t6SexZufBWA", decimals: 8, group: "Stocks" },
  { symbol: "DUKx", name: "Duke Energy xStock", mint: "XswU7kXY6dGgMqpiWW2jKSYVZMsCWv5LKcLaFBgYzPv", decimals: 8, group: "Stocks" },
  { symbol: "SOx", name: "Southern xStock", mint: "Xs5nNLYnMuwBTMQ7KnfCgfsDBa9WehDa1EZqzicarZm", decimals: 8, group: "Stocks" },
  { symbol: "AMTx", name: "American Tower xStock", mint: "XsvYPZkrDDg7259oDv5E76HSmeLWgHPgNEQ44KVbJJU", decimals: 8, group: "Stocks" },
  { symbol: "PLDx", name: "Prologis xStock", mint: "XsnXCL5FtHLHH1jW5Nknd5BjuazxnnkCAGR6fWPwPJL", decimals: 8, group: "Stocks" },
  { symbol: "EQIXx", name: "Equinix xStock", mint: "XsBo6pg8N9kk7YnL69NnBBSZBWDkF1gHWjTAXpYuAVo", decimals: 8, group: "Stocks" },
  { symbol: "FCXx", name: "Freeport xStock", mint: "XsT9Z9BYM5Bp2JAuKVgw1XLdENGyvQwC5C2gAuzeKyY", decimals: 8, group: "Stocks" },
  { symbol: "NEMx", name: "Newmont xStock", mint: "XssuE11NLek5vAeHNS2Jm8PFvT4PE7dtnpZwasWTGDT", decimals: 8, group: "Stocks" },
  { symbol: "ACNx", name: "Accenture xStock", mint: "Xs5UJzmCRQ8DWZjskExdSQDnbE6iLkRu2jjrRAB1JSU", decimals: 8, group: "Stocks" },
  { symbol: "ADPx", name: "ADP xStock", mint: "XsCBDrb61PyQqTJp7uHhD4vj1MkD5UK6jpxUBbgG7i1", decimals: 8, group: "Stocks" },
  { symbol: "PAYXx", name: "Paychex xStock", mint: "Xsuo3Vd8T7MVAx3miKJ1beX4sGutzdL3GJsjk1yFbxA", decimals: 8, group: "Stocks" },
  { symbol: "ISRGx", name: "Intuitive Surgical xStock", mint: "XsgBcHP3frsQGHr5EoDdoPZMANk52Y4JPg5BYx98NwL", decimals: 8, group: "Stocks" },
  { symbol: "MDTx", name: "Medtronic xStock", mint: "XsDgw22qRLTv5Uwuzn6T63cW69exG41T6gwQhEK22u2", decimals: 8, group: "Stocks" },
  { symbol: "BSXx", name: "Boston Scientific xStock", mint: "Xs7vm4sZj1LiNLvnxUCyUTuxRMTt4WGJfdbCASTYhN9", decimals: 8, group: "Stocks" },
  { symbol: "CVSx", name: "CVS xStock", mint: "XsKWyokwxJfb5aVBfDJYGte4wk2NPMNFo6SivouPeSy", decimals: 8, group: "Stocks" },
  { symbol: "SHWx", name: "Sherwin-Williams xStock", mint: "XsfgitU15HiJX9UJN2fhcpbfRr5P8XJXvC1nuJs3jAr", decimals: 8, group: "Stocks" },
  { symbol: "APDx", name: "Air Products xStock", mint: "XsdeDQyocwoXYq4rvm3eAxN4uDUqww78i9nKLABhp6h", decimals: 8, group: "Stocks" },
  { symbol: "ETNx", name: "Eaton xStock", mint: "Xs8S5L4HkJpeBWF1J4oyUX6rVwGHmG7GZ7PiChPt7nY", decimals: 8, group: "Stocks" },
  { symbol: "EMRx", name: "Emerson xStock", mint: "Xskqq9tKh2gc1PBJHf2q6jMgBpt3AojT3HVkWhjoY5h", decimals: 8, group: "Stocks" },
  { symbol: "MMMx", name: "3M xStock", mint: "XsTEo8W2L8JprN57bmJgatDT84z57ReJYizr5f32BfP", decimals: 8, group: "Stocks" },
  { symbol: "PHx", name: "Parker Hannifin xStock", mint: "XskVc7XiWmSqvzbjhA2LqGHQhvBdBNfatfeTpNru6KP", decimals: 8, group: "Stocks" },
  { symbol: "ROKx", name: "Rockwell xStock", mint: "XsnR8Rtrd8yFDGP3g2HwLdGiw58UcXjggXzgkL3pNYz", decimals: 8, group: "Stocks" },
  { symbol: "ITWx", name: "Illinois Tool Works xStock", mint: "Xs7NEcjqek7SN135xwSafr721njNVyenBdd7NDG2cYo", decimals: 8, group: "Stocks" },
  { symbol: "SNPSx", name: "Synopsys xStock", mint: "XsfGN1hFHbigfAzUY1nLRjrECm3ohGzVcim5pMqgp9d", decimals: 8, group: "Stocks" },
  { symbol: "CDNSx", name: "Cadence xStock", mint: "XsrB8RyBpbMWm8zCQutdT2n95BgNj4rJFfxuhHFjk2v", decimals: 8, group: "Stocks" },
  { symbol: "CRWDx", name: "CrowdStrike xStock", mint: "Xs7xXqkcK7K8urEqGg52SECi79dRp2cEKKuYjUePYDw", decimals: 8, group: "Stocks" },
  { symbol: "ZSx", name: "Zscaler xStock", mint: "Xsb1a2VbaT6rLLq48qcgMQ1iPbs5fW2JZZURBxKfhY6", decimals: 8, group: "Stocks" },
  { symbol: "FTNTx", name: "Fortinet xStock", mint: "XsWrVR5F8eUgoienkVAQLwjvtzEAUoWWcwhcDzu3qRX", decimals: 8, group: "Stocks" },
  { symbol: "TXNx", name: "Texas Instruments xStock", mint: "XsU4fHhJEFcrwNh4RYuHmWdaoCfsrWKEm4UEs3zTJwH", decimals: 8, group: "Stocks" },
  { symbol: "MRVLx", name: "Marvell xStock", mint: "XsuxRGDzbLjnJ72v74b7p9VY6N66uYgTCyfwwRjVCJA", decimals: 8, group: "Stocks" },
  { symbol: "APPx", name: "AppLovin xStock", mint: "XsPdAVBi8Zc1xvv53k4JcMrQaEDTgkGqKYeh7AYgPHV", decimals: 8, group: "Stocks" },
  { symbol: "XYZx", name: "Block xStock", mint: "XsDP3d7dBNMVVZT6W5abD9jxZPGbrenPaj322sWn9Ct", decimals: 8, group: "Stocks" },
  { symbol: "CLx", name: "Colgate xStock", mint: "XsWzjAeMsR9pMX1aKkq7uDKpr11daUHkmjXya15yCqd", decimals: 8, group: "Stocks" },
  { symbol: "KMBx", name: "Kimberly-Clark xStock", mint: "XsNnfg6KXzaRsH8PE9T9YEahq3MQpSZ3dQAa4hcL1SN", decimals: 8, group: "Stocks" },
  { symbol: "MDLZx", name: "Mondelez xStock", mint: "Xs3hGRD2NSyUUC1fjK5gKe8hXQgLoqxjR5WtYL1NBbg", decimals: 8, group: "Stocks" },
  { symbol: "PMx", name: "Philip Morris xStock", mint: "Xsba6tUnSjDae2VcopDB6FGGDaxRrewFCDa5hKn5vT3", decimals: 8, group: "Stocks" },
  { symbol: "MOx", name: "Altria xStock", mint: "XsztStxbbGZE63p8DyD8YCpzyWFJwwy2PNcyaf3cZz8", decimals: 8, group: "Stocks" },
  { symbol: "TJXx", name: "TJX xStock", mint: "XsPWZN3FYcrvpEnxrQqogbVZtxpRX9tFomymKw2dWJS", decimals: 8, group: "Stocks" },
  { symbol: "ROSTx", name: "Ross Stores xStock", mint: "XsPYJyoTnjc471VCHEERVBVrJ7xuQhDYWddPw6koNVV", decimals: 8, group: "Stocks" },
  { symbol: "DGx", name: "Dollar General xStock", mint: "Xsuex5gGigmPKMs6hsYpHbcg8HwBbBdWkGKub9MQbea", decimals: 8, group: "Stocks" },
  { symbol: "BBYx", name: "Best Buy xStock", mint: "Xsac5qkc4B254kpnb2qneeu6qsNX1fPtACeuNEiXWMR", decimals: 8, group: "Stocks" },
  { symbol: "GDx", name: "General Dynamics xStock", mint: "Xsgk6nv6V81zQms4mcvUiEtLDdVueXfWPRCaxayqkSN", decimals: 8, group: "Stocks" },
  { symbol: "NOCx", name: "Northrop Grumman xStock", mint: "Xs1eyZcwrzzYW3hDjfpm7PiJrC9RyFszsHpqfTeUTCE", decimals: 8, group: "Stocks" },
  { symbol: "LHXx", name: "L3Harris xStock", mint: "XssE4tb3kc3f5V5cRL6dsuffP9wDm915W4bAsyNf62A", decimals: 8, group: "Stocks" },
];

const GROUP_FOR_LANE: Record<string, SwapGroup> = {
  majors: "DeFi",
  metals: "Metals",
  fx: "FX",
  commodities: "Commodities",
  mexico: "FX",
};

function push(into: Map<string, SwapCoin>, coin: SwapCoin) {
  if (coin.mint.length < 32 || into.has(coin.mint)) return;
  into.set(coin.mint, coin);
}

const book = new Map<string, SwapCoin>();
for (const coin of EXTRA) push(book, coin);
for (const stable of STABLES) {
  push(book, { symbol: stable.symbol, name: stable.issuer, mint: stable.mint, decimals: stable.decimals, group: "Cash" });
}
for (const row of BOOK) {
  if (!row.mint || row.trade === false) continue;
  push(book, {
    symbol: row.symbol,
    name: row.name,
    mint: row.mint,
    decimals: row.decimals,
    group: GROUP_FOR_LANE[row.lane] ?? "DeFi",
  });
}
for (const row of BACKPACK) {
  push(book, { symbol: row.symbol, name: row.name, mint: row.mint, decimals: row.decimals, group: "Stocks" });
}
for (const [symbol, mint] of PRESTOCK_MINTS) {
  push(book, { symbol, name: symbol, mint, decimals: 6, group: "PreStocks" });
}

export const SWAP_BOOK: SwapCoin[] = [...book.values()];

export const SWAP_GROUPS: SwapGroup[] = ["Cash", "DeFi", "Memes", "Staked", "Stocks", "Metals", "FX", "Commodities", "PreStocks"];

export function swapCoin(mint: string): SwapCoin | undefined {
  return book.get(mint);
}

export function swapDecimals(mint: string): number | null {
  if (mint === SOL) return 9;
  return book.get(mint)?.decimals ?? null;
}

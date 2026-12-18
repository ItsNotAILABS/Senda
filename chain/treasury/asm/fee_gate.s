# sBPF fee split. r1 is the raw atom count.
# r0 is 0 to fund, 1 to reject an empty fund.
# r2 is the fee, (raw * 10) / 10000. r3 is the ticket, raw - fee.
# One cut. The same integer as splitFund, split_fund, and BearerTicket.fund.
jeq r1, 0, +7
mov64 r2, r1
mul64 r2, 10
div64 r2, 10000
mov64 r3, r1
sub64 r3, r2
mov64 r0, 0
exit
mov64 r0, 1
exit

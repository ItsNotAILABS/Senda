# Build break

wallet-context.tsx is on the client and imports desk-user.server.ts.
That file name is denied in the client build.

Move openDeskUser to a file that is not named .server.
Do not change the account row or the wallet connect.

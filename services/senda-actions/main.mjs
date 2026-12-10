/** Private Senda Actions operator service. Never exposed through the Senda app server. */
import {createActionsServer} from "./server.mjs";
const env=process.env;
const config={
 sendaRoot:env.SENDA_ACTIONS_SENDA_ROOT,
 parralaxRoot:env.SENDA_ACTIONS_PARRALAX_ROOT,
 receiptRoot:env.SENDA_ACTIONS_RECEIPT_ROOT,
 signingKey:env.SENDA_ACTIONS_RECEIPT_KEY,
};
if(!config.sendaRoot||!config.receiptRoot||!config.signingKey)
 throw Error("Set SENDA_ACTIONS_SENDA_ROOT, SENDA_ACTIONS_RECEIPT_ROOT and SENDA_ACTIONS_RECEIPT_KEY.");
const port=Number(env.SENDA_ACTIONS_PORT||8796);
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error("INVALID_ACTIONS_PORT");
const server=createActionsServer({config,operatorToken:env.SENDA_ACTIONS_OPERATOR_TOKEN,
 readToken:env.SENDA_ACTIONS_READ_TOKEN||env.SENDA_ACTIONS_OPERATOR_TOKEN,
 logger:row=>process.stdout.write(JSON.stringify({kind:"senda.actions.run",...row})+"\n")});
server.listen(port,"127.0.0.1",()=>{
 process.stdout.write(JSON.stringify({service:"senda-actions",listen:"127.0.0.1",port,remoteAccess:false,
  moneyMovement:false,productionCertified:false})+"\n");
});

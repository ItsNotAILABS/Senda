import { createFileRoute } from "@tanstack/react-router";
import { FriendsMoneyDesk } from "@/components/friends-money-desk";
import { MoneyCorridorView } from "@/components/money-corridor-view";
export const Route = createFileRoute("/payments/")({
 component: Page,
});
function Page(){
 return <><FriendsMoneyDesk/><div className="mx-auto mt-6 max-w-[960px]"><MoneyCorridorView/></div></>;
}

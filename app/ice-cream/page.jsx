import IceCreamMode from "@/components/IceCreamMode";

export const metadata = {
  title: "Ice Cream Mode",
  description: "Shhh. He's sleeping.",
};

// Standalone easter-egg page. Not linked in the nav on purpose — it lives at
// /ice-cream for anyone who stumbles onto it.
export default function IceCreamPage() {
  return <IceCreamMode />;
}

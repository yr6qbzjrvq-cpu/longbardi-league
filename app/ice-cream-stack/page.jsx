import IceCreamStackGame from "@/components/IceCreamStackGame";

export const metadata = {
  title: "Ice Cream Stack",
  description: "Stack the ice cream sandwiches as high as you can — miss and you're fired.",
};

// Standalone canvas mini-game. Reachable at /ice-cream-stack and linked on the
// Commissioner Dashboard; not in the public nav (flip that later if you want).
export default function IceCreamStackPage() {
  return <IceCreamStackGame />;
}

import { createFileRoute } from "@tanstack/react-router";
import { TreasureCollection } from "@/components/treasure-collection";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <TreasureCollection />;
}

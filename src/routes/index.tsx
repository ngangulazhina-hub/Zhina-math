import { createFileRoute } from "@tanstack/react-router";
import { ZhinaApp } from "@/components/zhina/app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <ZhinaApp />;
}

"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { startProgramAction } from "../actions";

export function StartButton() {
  const router = useRouter();
  const [p, start] = useTransition();
  return (
    <Button size="lg" arrow disabled={p} onClick={() => start(async () => { await startProgramAction(); router.refresh(); })}>
      {p && <Loader2 className="size-4 animate-spin" />} Start designing
    </Button>
  );
}

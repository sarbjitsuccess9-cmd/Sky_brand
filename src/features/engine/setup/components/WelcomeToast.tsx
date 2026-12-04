"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast";

/** One-time "you're all set" toast after setup finishes (cookie set by finishSetupAction). */
export function WelcomeToast({ name }: { name: string }) {
  const { toast } = useToast();
  useEffect(() => {
    document.cookie = "sky_welcome=; Max-Age=0; path=/";
    toast({ kind: "success", title: `Welcome aboard, ${name}!`, body: "Your business is set up and your storefront is live. Here's your dashboard." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

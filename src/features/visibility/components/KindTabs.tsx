"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Tabs } from "@/components/ui/Interactive";

/** Products | Services | Courses switcher for the home page (panels are server-rendered). */
export function KindTabs({ panels }: { panels: { value: string; label: string; node: React.ReactNode }[] }) {
  const [tab, setTab] = useState(panels[0]?.value ?? "");
  const cur = panels.find((p) => p.value === tab) ?? panels[0];
  return (
    <div>
      <Tabs tabs={panels.map((p) => ({ value: p.value, label: p.label }))} value={tab} onChange={setTab} className="mb-6" />
      <AnimatePresence mode="wait">
        <motion.div key={cur?.value} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          {cur?.node}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { timeAgo } from "@/lib/format";
import { askQuestionAction } from "../actions";
import type { Question } from "../queries";

/** Course Q&A forum: learners ask, staff answer from Admin → Academy. */
export function QnA({ slug, lessonId, questions }: { slug: string; lessonId: number; questions: Question[] }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const ask = async () => {
    setBusy(true);
    const r = await askQuestionAction({ slug, lessonId, body });
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: r.error ?? "Couldn't post your question" });
    setBody("");
    toast({ kind: "success", title: "Question posted", body: "A mentor will answer here." });
    router.refresh();
  };
  return (
    <section className="mt-8 rounded-3xl border border-line bg-white p-5" data-testid="qna">
      <p className="flex items-center gap-2 font-display text-lg font-bold"><MessageSquare className="size-5 text-brand" /> Questions &amp; answers</p>
      <Textarea className="mt-3" placeholder="Ask anything about this lesson…" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
      <Button type="button" size="sm" className="mt-2" onClick={ask} disabled={busy || body.trim().length < 5}>Post question</Button>
      <ul className="mt-4 space-y-3">
        {questions.map((q) => (
          <li key={q.id} className="rounded-2xl bg-mist p-3.5 text-[14px]">
            <p><span className="font-semibold">{q.asker_name}</span> <span className="text-[12px] text-faint">· {timeAgo(q.created_at)}</span></p>
            <p className="mt-1">{q.body}</p>
            {q.answer ? (
              <p className="mt-2 rounded-xl bg-white p-3"><span className="font-semibold text-brand">{q.answered_by || "Sky mentor"}:</span> {q.answer}</p>
            ) : (
              <p className="mt-2 text-[12px] text-faint">Waiting for a mentor…</p>
            )}
          </li>
        ))}
        {questions.length === 0 && <li className="text-[13px] text-muted">No questions yet.</li>}
      </ul>
    </section>
  );
}

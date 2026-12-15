"use client";

import { useActionState, useRef } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { Textarea, FormError } from "@/components/ui/Form";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import { clientNoteAction, clientStartCaseAction, clientUploadAction } from "../clientActions";

/** Upload (or replace) one paper on a checklist item. */
export function UploadPaper({ caseId, itemId, replace }: { caseId: number; itemId: number; replace?: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(clientUploadAction, undefined);
  useActionToast(state, () => { ref.current?.reset(); router.refresh(); });
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="case" value={caseId} />
      <input type="hidden" name="item" value={itemId} />
      <label className="flex min-w-0 flex-1 basis-48 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line bg-white px-3 py-2 text-[12.5px] text-muted hover:border-brand">
        <FileUp className="size-4 shrink-0 text-brand" />
        <input type="file" name="file" required aria-label={replace ? "Choose a new file" : "Choose a file"} className="min-w-0 flex-1 text-[12px] file:mr-2 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1 file:text-[12px] file:font-semibold file:text-white" />
      </label>
      <SubmitButton size="sm" variant={replace ? "outline" : "primary"}>{replace ? "Send a new version" : "Send"}</SubmitButton>
      <FormError message={state?.ok === false ? state.error : null} />
    </form>
  );
}

export function MessageAdvisor({ caseId }: { caseId: number }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(clientNoteAction, undefined);
  useActionToast(state, () => { ref.current?.reset(); router.refresh(); });
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="case" value={caseId} />
      <Textarea name="body" rows={3} maxLength={2000} required placeholder="Ask a question or tell us something about these papers…" />
      <SubmitButton size="sm" variant="dark">Send to my advisor</SubmitButton>
      <FormError message={state?.ok === false ? state.error : null} />
    </form>
  );
}

export function StartCase({ code, name }: { code: string; name: string }) {
  const router = useRouter();
  const [state, action] = useActionState(clientStartCaseAction, undefined);
  useActionToast(state, (s) => { router.refresh(); void s; });
  return (
    <form action={action}>
      <input type="hidden" name="type" value={code} />
      <SubmitButton size="sm" variant="outline">Start {name}</SubmitButton>
    </form>
  );
}

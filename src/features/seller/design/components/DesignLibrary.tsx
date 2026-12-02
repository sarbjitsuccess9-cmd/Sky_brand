"use client";

import { useActionState } from "react";
import { Download, Trash2 } from "lucide-react";
import { btnClass } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { deleteDesignAction } from "../actions";
import type { SavedDesign } from "../queries";

export function DesignLibrary({ designs }: { designs: SavedDesign[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
      {designs.map((d) => (
        <figure key={d.id} className="ph-card group overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.image_path} alt={d.name} loading="lazy" className="aspect-square w-full object-cover" />
          <figcaption className="flex items-center gap-1 p-2.5">
            <span className="min-w-0 flex-1">
              <span className="ph-strong block truncate text-[12.5px] font-extrabold">{d.name}</span>
              <span className="ph-muted block truncate text-[11px]">{d.product_name ?? "Library"}</span>
            </span>
            <a href={d.image_path} download className={btnClass("ghost", "sm", true)} aria-label="Download">
              <Download className="size-3.5" />
            </a>
            <DeleteDesign id={d.id} />
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function DeleteDesign({ id }: { id: number }) {
  const [state, action] = useActionState(deleteDesignAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <SubmitBtn variant="ghost" size="sm" confirm="Remove this design from your library? Product photos keep their copy.">
        <Trash2 className="size-3.5" />
        <span className="sr-only">Remove</span>
      </SubmitBtn>
    </form>
  );
}

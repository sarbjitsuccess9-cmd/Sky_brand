import { redirect } from "next/navigation";

// Short alias: customers live inside the bill generator.
export default function Page() {
  redirect("/engine/invoices/customers");
}

import "server-only";
import { runEnquirySweepCore } from "./core";

export async function runEnquirySweep(): Promise<string> {
  const r = await runEnquirySweepCore();
  return `${r.offersExpired} offer(s) expired, ${r.enquiriesExpired} enquiry(ies) closed, ${r.reoffered} new offer(s)`;
}

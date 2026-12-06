import { getViewer, listContactOptions, myRequests, type ContactKind } from "../contact";
import { ContactHub } from "./ContactHub";

/**
 * Drop-in "Talk to us" for any server page:  <ContactHubServer topic="platform:amazon" />
 * Shows the options this viewer may use (audience + plan from the registry), the ones for `topic` first, and their open requests.
 */
export async function ContactHubServer({ topic, kinds, showRequests = true, title }: { topic?: string; kinds?: ContactKind[]; showRequests?: boolean; title?: string }) {
  const viewer = await getViewer();
  const [options, requests] = await Promise.all([listContactOptions(viewer, { topic, kinds }), showRequests ? myRequests(viewer) : Promise.resolve([])]);
  return <ContactHub options={options} requests={requests} signedIn={viewer.role !== "guest"} title={title} billingHref={viewer.role === "entrepreneur" ? "/engine/billing" : "/support"} />;
}

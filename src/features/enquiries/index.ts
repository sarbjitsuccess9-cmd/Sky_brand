import "server-only";

/**
 * Public API of the enquiry engine (the contract the professional-partner workstream PR plugs into).
 * Everything else in this folder is internal. Full contract: docs/modules/leads.md
 */
export { createEnquiry, offerTo, autoOffer, pick, claim, release, decline, listFor, getFor, closeEnquiry, eligiblePartners, upsertPartner, creditsFor, grantCredits, onAssigned, periodKey } from "./core";
export type { Partner, PartnerProfile, NewEnquiry, Candidate, Credits, AssignHook, Result, ListScope } from "./core";
export type { PartnerCard } from "./anonymise";
export { BUDGET_BANDS, URGENCIES, firstNameOf, scrubText } from "./anonymise";

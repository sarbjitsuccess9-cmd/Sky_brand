# Enquiry engine

See **docs/modules/leads.md** — it holds the full claim/assign contract (`@/features/enquiries`), the privacy rules and the admin screens.
Quick map: code `src/features/enquiries/` (`core.ts` engine, `anonymise.ts` what partners may see, `queries.ts` admin reads, `actions.ts` public + admin actions, `sweep.ts` job),
pages `/enquire`, `/admin/enquiries`, `/admin/enquiries/[id]`, migration `087`, seed `102`.

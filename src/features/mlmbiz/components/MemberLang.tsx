"use client";

import { I18nProvider, LanguagePicker, type Lang } from "../i18n";

/** Language picker for the member site header. The server re-renders with the saved cookie after a change. */
export function MemberLang({ lang }: { lang: Lang }) {
  return <I18nProvider initial={lang}><LanguagePicker refresh /></I18nProvider>;
}

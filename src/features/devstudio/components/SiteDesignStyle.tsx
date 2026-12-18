import { getSiteDesignCss } from "../queries";

/** Staff edits from Admin → Developer (token colours, logo look, custom CSS). Renders nothing until something is edited. */
export async function SiteDesignStyle() {
  const css = await getSiteDesignCss();
  return css ? <style id="sky-design" dangerouslySetInnerHTML={{ __html: css }} /> : null;
}

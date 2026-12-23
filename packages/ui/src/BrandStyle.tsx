/** Recolours the page for one college. `css` comes from `brandCss`, which only builds it from a checked colour. */
export default function BrandStyle({ css }: { css: string | undefined }) {
  return css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null;
}

# components/ui

Vendored from [coss ui](https://coss.com/ui/docs) (MIT, © 2025 coss.com and
Origin UI — https://github.com/cosscom/ui), built on Base UI and Tailwind CSS.
Sources were copied from the coss ui registry (`https://coss.com/ui/r/<name>.json`)
with only import paths changed (`@/lib/utils`, `@/components/ui/*`) and
lucide icons swapped for inline SVG of the same glyphs so no icon package is
added. Restyle through the tokens in `app/globals.css`, not by editing these
files, so later upstream updates stay a straight copy.

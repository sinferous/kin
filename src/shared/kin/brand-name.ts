// Kin: show the product name "Kin" in user-facing text.
// Upstream copy says "Orca" in English fallbacks and catalogs. This swaps the word
// at display time, so upstream strings and catalogs stay unchanged and merges stay simple.
// Internal identifiers (CLI `orca`, `~/.orca`, `orca.yaml`) are lower case and untouched.

// Not inside a Latin word ("OrcaServer", "Orcas"); CJK text joins words with no space ("Orca는").
const BRAND_WORD = /(?<![A-Za-z])Orca(?![A-Za-z])/g
// English only: "an Orca" becomes "a Kin". In German "An Orca" means "to Orca" and stays "An".
// The u flag makes "an" a whole word, so "Çalışan Orca" (Turkish) is left as it is.
const BRAND_WITH_ARTICLE = /(?<![\p{L}])(?:(an|An) )?Orca(?![A-Za-z])/gu

export const KIN_PRODUCT_NAME = 'Kin'

export function applyKinBrand(text: string, language = 'en'): string {
  if (!text.includes('Orca')) {
    return text
  }
  if (!language.toLowerCase().startsWith('en')) {
    return text.replace(BRAND_WORD, KIN_PRODUCT_NAME)
  }
  return text.replace(BRAND_WITH_ARTICLE, (_match, article: string | undefined) =>
    article ? `${article === 'An' ? 'A' : 'a'} ${KIN_PRODUCT_NAME}` : KIN_PRODUCT_NAME
  )
}

export const KIN_BRAND_POST_PROCESSOR = 'kinBrand'

// i18next post-processor: runs on every t() result, after interpolation.
export const kinBrandPostProcessor = {
  type: 'postProcessor' as const,
  name: KIN_BRAND_POST_PROCESSOR,
  process: (
    value: string,
    _key: string | string[],
    options: { lng?: string },
    translator: { language?: string }
  ): string => applyKinBrand(value, options?.lng ?? translator?.language ?? 'en')
}

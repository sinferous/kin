// Kin: show the product name "Kin" in user-facing text.
// Upstream copy says "Orca" in English fallbacks and catalogs. This swaps the word
// at display time, so upstream strings stay unchanged and merges stay simple.
// Internal identifiers (CLI `orca`, `~/.orca`, `orca.yaml`) are lower case and untouched.
const BRAND_WORD = /\b(an |An )?Orca\b(?![A-Za-z])/g

export const KIN_PRODUCT_NAME = 'Kin'

export function applyKinBrand(text: string): string {
  if (!text.includes('Orca')) {
    return text
  }
  return text.replace(BRAND_WORD, (_match, article: string | undefined) => {
    if (article === 'an ') {
      return `a ${KIN_PRODUCT_NAME}`
    }
    if (article === 'An ') {
      return `A ${KIN_PRODUCT_NAME}`
    }
    return KIN_PRODUCT_NAME
  })
}

export const KIN_BRAND_POST_PROCESSOR = 'kinBrand'

// i18next post-processor: runs on every t() result, after interpolation.
export const kinBrandPostProcessor = {
  type: 'postProcessor' as const,
  name: KIN_BRAND_POST_PROCESSOR,
  process: (value: string): string => applyKinBrand(value)
}

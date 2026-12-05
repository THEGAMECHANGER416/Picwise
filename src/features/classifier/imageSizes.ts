import type { ClassifierImageSize } from '@/store/useSettingsStore';

/**
 * How large an image the model reads. Speed is mostly set by image tokens:
 * the vision encoder makes about one token per 32×32 pixels, so tokens grow
 * with the image's area, and every question re-reads the image.
 *
 * - maxDimension: long edge of the exported JPEG (resized natively, before
 *   llama.cpp ever sees it).
 * - maxTokens: llama.cpp's cap (image_max_tokens). The square of maxDimension
 *   stays under 2× this cap, so an image is never split into tiles (tiles
 *   plus a thumbnail would cost more tokens, not fewer).
 *
 * 'small' (512 px, ≤256 tokens) is what LFM2-VL encoders use for one tile:
 * about 4× fewer image tokens than 'large', at the cost of fine text.
 * 'large' is d1-omni-600M's own upper limit (896 tokens).
 */
export const IMAGE_SIZES: Record<
  ClassifierImageSize,
  { maxDimension: number; maxTokens: number }
> = {
  small: { maxDimension: 512, maxTokens: 256 },
  medium: { maxDimension: 768, maxTokens: 576 },
  large: { maxDimension: 1024, maxTokens: 896 },
};

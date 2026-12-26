import FastImage, { type FastImageProps } from '@d11/react-native-fast-image';
import type { ComponentType } from 'react';
import type { ImageStyle, StyleProp } from 'react-native';

/**
 * Cached, downsampling image (FastImage → Glide on Android): decodes at the
 * displayed size instead of the full-resolution original and keeps a disk
 * cache, so photo grids and pagers stay fast on revisit.
 *
 * Why a wrapper: FastImage's published typings extend `FlexStyle` /
 * `ShadowStyleIOS`, which React Native 0.88 no longer exports, so its `style`
 * prop rejects valid styles. This re-types `style` with RN's own `ImageStyle`
 * in exactly one place. Runtime behaviour is FastImage's, unchanged.
 */
export type CachedImageProps = Omit<FastImageProps, 'style'> & {
  style?: StyleProp<ImageStyle>;
};

export const CachedImage =
  FastImage as unknown as ComponentType<CachedImageProps> & {
    resizeMode: typeof FastImage.resizeMode;
    priority: typeof FastImage.priority;
    preload: typeof FastImage.preload;
  };

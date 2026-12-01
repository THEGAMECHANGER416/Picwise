import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';
import type * as React from 'react';

/**
 * Codegen spec for PhotoViewerView.kt: the native full-screen photo pager.
 *
 * Android does all the motion: Compose's HorizontalPager (system fling and
 * snap physics) with Telephoto zoomable images (pinch, double tap, pan,
 * fling; a zoomed pan past the edge hands off to the pager). JS only feeds
 * it photos and reacts to its events.
 */

export interface ViewerPhoto {
  /** Stable MediaStore id: pages are keyed by it. */
  id: string;
  /** content:// URI. */
  uri: string;
  /** Accessibility label. */
  label: string;
}

type IndexEvent = Readonly<{ index: CodegenTypes.Int32 }>;
type ZoomEvent = Readonly<{ zoomed: boolean }>;
type EmptyEvent = Readonly<{}>;

export interface NativeProps extends ViewProps {
  photos: ReadonlyArray<Readonly<ViewerPhoto>>;
  /** Page shown on mount (later moves go through the setIndex command). */
  initialIndex: CodegenTypes.Int32;
  /** Pages kept composed either side of the current one. */
  preloadPages: CodegenTypes.Int32;
  /** A swipe settled on page `index` (also fired when the list shifts). */
  onIndexChange: CodegenTypes.DirectEventHandler<IndexEvent>;
  onPhotoTap: CodegenTypes.DirectEventHandler<EmptyEvent>;
  /** The current photo left / returned to 1×. */
  onZoomChange: CodegenTypes.DirectEventHandler<ZoomEvent>;
  /** Upward flick at 1×. */
  onSwipeUp: CodegenTypes.DirectEventHandler<EmptyEvent>;
  /** Downward drag/flick at 1× past the dismiss threshold. */
  onDismiss: CodegenTypes.DirectEventHandler<EmptyEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  /** Shows page `index` immediately (no animation). */
  setIndex: (
    viewRef: React.ElementRef<ComponentType>,
    index: CodegenTypes.Int32,
  ) => void;
  /** Animates the current photo back to 1×. */
  resetZoom: (viewRef: React.ElementRef<ComponentType>) => void;
}

export const Commands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setIndex', 'resetZoom'],
});

export default codegenNativeComponent<NativeProps>(
  'PicwisePhotoViewer',
) as ComponentType;

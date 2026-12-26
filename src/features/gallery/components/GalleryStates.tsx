import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import {
  Banner,
  EmptyState,
  IconButton,
  SectionHeader,
  Wordmark,
} from '@/components';
import {
  ChevronLeft,
  CircleAlert,
  Images,
  Settings,
  ShieldAlert,
} from '@/components/icons';
import type { PhotoAccess } from '@/features/permissions/photoPermission';
import type { AppError } from '@/lib/errors';

import type { LibraryStats } from '../api/mediaLibrary';
import type { GalleryState } from '../galleryReducer';
import { GridSkeleton } from './GridSkeleton';
import { StorageSummary } from './StorageSummary';

/** Back, brand wordmark + Settings entry point (shared by every gallery state). */
export function GalleryTopBar({
  onOpenSettings,
  onBack,
}: {
  onOpenSettings: () => void;
  /** Shown when the gallery isn't the first screen (it's opened from the deck). */
  onBack?: () => void;
}) {
  return (
    <View style={styles.topBar}>
      {onBack ? (
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Back"
          onPress={onBack}
        />
      ) : null}
      <Wordmark />
      <View style={styles.trailing}>
        <IconButton
          icon={Settings}
          accessibilityLabel="Settings"
          onPress={onOpenSettings}
        />
      </View>
    </View>
  );
}

export interface GalleryHeaderProps {
  onBack?: () => void;
  stats: LibraryStats | null;
  limited: boolean;
  onOpenSettings: () => void;
  onRequestAccess: () => void;
  onLayout: React.ComponentProps<typeof View>['onLayout'];
}

/** List header: top bar, storage summary, partial-access nudge, section title. */
export function GalleryHeader({
  onBack,
  stats,
  limited,
  onOpenSettings,
  onRequestAccess,
  onLayout,
}: GalleryHeaderProps) {
  return (
    <View style={styles.header} onLayout={onLayout}>
      <GalleryTopBar onOpenSettings={onOpenSettings} onBack={onBack} />
      <StorageSummary stats={stats} limited={limited} />
      {limited ? (
        <Banner
          tone="info"
          title="You've shared some photos"
          message="Allow access to all photos so Picwise can find more clutter."
          action={{ label: 'Allow all', onPress: onRequestAccess }}
        />
      ) : null}
      <SectionHeader title="Recent" variant="rule" />
    </View>
  );
}

export interface NoPhotoAccessProps {
  access: PhotoAccess;
  onRequestAccess: () => void;
  onOpenSystemSettings: () => void;
}

/** Shown instead of the grid when photos can't be read. */
export function NoPhotoAccess({
  access,
  onRequestAccess,
  onOpenSystemSettings,
}: NoPhotoAccessProps) {
  if (access === 'unavailable') {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Photos aren't available"
        message="This device doesn't offer a photo library Picwise can read."
      />
    );
  }
  const blocked = access === 'blocked';
  return (
    <EmptyState
      icon={ShieldAlert}
      title="Photo access is off"
      message={
        blocked
          ? 'Turn on Photos access for Picwise in Settings to find clutter.'
          : 'Picwise needs access to your photos to find clutter.'
      }
      action={{
        label: blocked ? 'Open Settings' : 'Allow access',
        onPress: blocked ? onOpenSystemSettings : onRequestAccess,
      }}
    />
  );
}

export interface GridEmptyStateProps {
  status: GalleryState['status'];
  error: AppError | null;
  limited: boolean;
  columns: number;
  tileSize: number;
  onRetry: () => void;
  onRequestAccess: () => void;
}

/** What the grid shows with no photos: skeleton, error, or an empty library. */
export function GridEmptyState({
  status,
  error,
  limited,
  columns,
  tileSize,
  onRetry,
  onRequestAccess,
}: GridEmptyStateProps) {
  if (status === 'error') {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Couldn't load your photos"
        message={error?.userMessage}
        action={{ label: 'Try again', onPress: onRetry }}
      />
    );
  }
  if (status !== 'ready') {
    return <GridSkeleton columns={columns} tileSize={tileSize} />;
  }
  if (limited) {
    return (
      <EmptyState
        icon={Images}
        title="No photos shared"
        message="You've chosen to share specific photos, but none are selected yet."
        action={{ label: 'Choose photos', onPress: onRequestAccess }}
      />
    );
  }
  return (
    <EmptyState
      icon={Images}
      title="No photos yet"
      message="Photos you take or save will show up here."
    />
  );
}

const styles = StyleSheet.create(theme => ({
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: -theme.spacing.md,
  },
  trailing: { marginLeft: 'auto' },
}));

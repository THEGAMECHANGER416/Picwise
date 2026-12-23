import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, useWindowDimensions, View } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import {
  Button,
  CachedImage,
  EmptyState,
  Icon,
  Screen,
  ScreenHeader,
  toast,
} from '@/components';
import { CircleCheck, Trash2, Undo2 } from '@/components/icons';
import type { RemoveMode } from '@/features/gallery/api/mediaLibrary';
import { filterExistingPhotos } from '@/features/gallery/api/mediaLibrary';
import { DeleteSheet } from '@/features/gallery/components/DeleteSheet';
import {
  removedMessage,
  removeWithConfirmation,
} from '@/features/gallery/removePhotosFlow';
import {
  type MarkedPhoto,
  useDecisionsStore,
} from '@/features/scan/decisionsStore';
import { formatMonth } from '@/features/scan/months';
import { formatBytes, formatCount } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { logger } from '@/lib/logger';

import { FreedCelebration } from './components/FreedCelebration';

type Props = RootStackScreenProps<'Review'>;

const GAP = 3;
const keyExtractor = (entry: MarkedPhoto) => entry.photo.id;

function columnsFor(width: number): number {
  return width >= 600 ? 5 : 3;
}

/**
 * Everything swiped left, in one place. Tap a photo to keep it after all;
 * "Delete" sends them all to Android's single system confirmation.
 */
export function ReviewScreen({ navigation }: Props) {
  const markedMap = useDecisionsStore(s => s.marked);
  const marked = useMemo(
    () => [...markedMap.values()].sort((a, b) => b.markedAt - a.markedAt),
    [markedMap],
  );
  const totalBytes = useMemo(
    () => marked.reduce((sum, m) => sum + m.photo.sizeBytes, 0),
    [marked],
  );

  const { width } = useWindowDimensions();
  const columns = columnsFor(width);
  const tile = width / columns;
  const tileStyle = useMemo(() => ({ width: tile, height: tile }), [tile]);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [freed, setFreed] = useState<{
    count: number;
    bytes: number;
    mode: RemoveMode;
  } | null>(null);
  const busyRef = useRef(false);

  const unmark = useCallback((entry: MarkedPhoto) => {
    haptics.selection();
    useDecisionsStore.getState().unmark(entry.photo.id);
    toast.show('Kept · back in its month');
  }, []);

  const keepAll = useCallback(() => {
    Alert.alert(
      'Keep all of these?',
      'They go back to their months, so you can swipe them again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Keep all',
          onPress: () => {
            const { unmark: unmarkOne, marked: current } =
              useDecisionsStore.getState();
            [...current.keys()].forEach(unmarkOne);
          },
        },
      ],
    );
  }, []);

  const confirm = useCallback(async (mode: RemoveMode) => {
    setSheetVisible(false);
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const entries = [...useDecisionsStore.getState().marked.values()];
      // Some may be gone already (deleted in another app): the system
      // request is all-or-nothing, so ask only for what still exists.
      let existing: Set<string>;
      try {
        existing = await filterExistingPhotos(entries.map(e => e.photo.id));
      } catch (error) {
        logger.warn('Review: existence check failed', { error });
        existing = new Set(entries.map(e => e.photo.id));
      }
      const gone = new Set(
        entries.map(e => e.photo.id).filter(id => !existing.has(id)),
      );
      if (gone.size > 0) {
        useDecisionsStore.getState().forget(gone);
      }
      const photos = entries
        .filter(e => existing.has(e.photo.id))
        .map(e => e.photo);
      if (photos.length === 0) {
        return;
      }
      const outcome = await removeWithConfirmation(photos, mode);
      if (outcome !== 'removed') {
        return; // cancelled: everything stays marked
      }
      useDecisionsStore.getState().forget(new Set(photos.map(p => p.id)));
      const bytes = photos.reduce((sum, p) => sum + p.sizeBytes, 0);
      setFreed({ count: photos.length, bytes, mode });
      // Spoken for screen readers; the celebration is visual.
      toast.show(removedMessage(photos.length, bytes, mode));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const renderItem = useCallback<ListRenderItem<MarkedPhoto>>(
    ({ item }) => (
      <ReviewTile entry={item} sizeStyle={tileStyle} onPress={unmark} />
    ),
    [tileStyle, unmark],
  );

  if (freed !== null) {
    return (
      <Screen>
        <FreedCelebration
          count={freed.count}
          bytes={freed.bytes}
          mode={freed.mode}
          onDone={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <ScreenHeader
          title="Review"
          subtitle={
            marked.length > 0
              ? `${formatCount(marked.length)} photo${
                  marked.length === 1 ? '' : 's'
                } · ${formatBytes(totalBytes)}. Tap one to keep it.`
              : undefined
          }
          right={
            marked.length > 0 ? (
              <Button
                label="Keep all"
                variant="ghost"
                size="sm"
                icon={Undo2}
                onPress={keepAll}
              />
            ) : undefined
          }
        />
      </View>
      {marked.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title="Nothing to delete"
          message="Photos you swipe left wait here, so you can check them before anything is deleted."
          action={{
            label: 'Back to swiping',
            onPress: () => navigation.goBack(),
          }}
        />
      ) : (
        <>
          <FlashList
            data={marked}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            numColumns={columns}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
          />
          <View style={styles.footer}>
            <Button
              label={`Delete ${formatCount(marked.length)} photo${
                marked.length === 1 ? '' : 's'
              } · ${formatBytes(totalBytes)}`}
              icon={Trash2}
              variant="danger"
              size="lg"
              fullWidth
              loading={busy}
              onPress={() => {
                haptics.warning();
                setSheetVisible(true);
              }}
            />
          </View>
        </>
      )}
      <DeleteSheet
        visible={sheetVisible}
        count={marked.length}
        totalBytes={totalBytes}
        onConfirm={confirm}
        onCancel={() => setSheetVisible(false)}
      />
    </Screen>
  );
}

const ReviewTile = React.memo(function ReviewTileView({
  entry,
  sizeStyle,
  onPress,
}: {
  entry: MarkedPhoto;
  sizeStyle: { width: number; height: number };
  onPress: (entry: MarkedPhoto) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(entry)}
      accessibilityRole="button"
      accessibilityLabel={`Photo from ${formatMonth(entry.month)}. Keep it`}
      style={({ pressed }) => [
        styles.tile,
        sizeStyle,
        pressed && styles.pressed,
      ]}
    >
      <CachedImage
        source={{ uri: entry.photo.uri }}
        style={styles.image}
        resizeMode={CachedImage.resizeMode.cover}
      />
      <View style={styles.badge}>
        <Icon icon={Trash2} size={12} color="onDanger" strokeWidth={2.5} />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create((theme, rt) => ({
  header: { paddingHorizontal: theme.spacing.lg },
  grid: { paddingBottom: theme.spacing.lg },
  tile: { padding: GAP / 2 },
  pressed: { opacity: 0.6 },
  image: { flex: 1, backgroundColor: theme.colors.skeleton },
  badge: {
    position: 'absolute',
    top: theme.spacing.xs + GAP / 2,
    right: theme.spacing.xs + GAP / 2,
    width: 22,
    height: 22,
    borderRadius: theme.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.danger,
  },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: rt.insets.bottom + theme.spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
}));

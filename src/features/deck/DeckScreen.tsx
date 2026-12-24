import React, { useCallback, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
import { EmptyState, Screen } from '@/components';
import { Images } from '@/components/icons';
import { ModelDownloadSheet } from '@/features/classifier/components/ModelDownloadSheet';
import { useModelStatus } from '@/features/classifier/modelStore';
import { NoPhotoAccess } from '@/features/gallery/components/GalleryStates';
import {
  canReadPhotos,
  usePhotoAccess,
} from '@/features/permissions/usePhotoAccess';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { noteInteraction } from '@/features/scan/interactionGate';
import {
  pauseScan,
  resumeScan,
  useScanStatus,
} from '@/features/scan/scanEngine';
import { haptics } from '@/lib/haptics';

import { useDeck } from './batch/useDeck';
import type { DeckCard, PhotoCard } from './cards/deckCard';
import { PHOTO_SIDES, swipeSides } from './cards/swipeSides';
import { CardStack, type CardStackHandle } from './components/CardStack';
import { DeckActionBar } from './components/DeckActionBar';
import { DeckHeader } from './components/DeckHeader';
import { EdgeGlow } from './components/EdgeGlow';
import {
  type Peek,
  type PeekGeometry,
  PeekOverlay,
} from './components/PeekOverlay';
import { ReviewBar } from './components/ReviewBar';
import { ScanStrip } from './components/ScanStrip';
import { DeckState } from './components/states/DeckState';
import {
  type SideTones,
  STACK_LAYOUT,
  type SwipeDirection,
  type SwipeValues,
} from './swipeMotion';

type Props = RootStackScreenProps<'Deck'>;

/** Card size: the free space, at most a 3:4 portrait. */
const CARD_ASPECT = 3 / 4;
/** Least height for the buttons and the stacked cards peeking out above. */
const MIN_CONTROLS_HEIGHT = 136;
/** In a very short window (landscape, split screen): never zero or negative. */
const MIN_CARD_HEIGHT = 96;

function useSwipeValues(): SwipeValues {
  const glow = useSharedValue(0);
  const tones = useSharedValue<SideTones>({ left: 'danger', right: 'success' });
  return useMemo(() => ({ glow, tones }), [glow, tones]);
}

/**
 * Home: the swipe deck. The background scan fills it with the clutter that
 * takes the most space, a batch at a time, one card per photo: swipe left to
 * mark it for deletion, right to keep it. A checkpoint card ends each batch.
 * Nothing is deleted here; marked photos wait in Review for one confirmation.
 */
export function DeckScreen({ navigation }: Props) {
  usePreload('Gallery', 'Review', 'Settings');
  const { access, request, openSettings } = usePhotoAccess();
  const { status: modelStatus } = useModelStatus();
  const libraryEmpty = useScanStatus(s => s.library?.count === 0);
  const marked = useDecisionsStore(s => s.marked);
  const deck = useDeck();

  // ---- swipes ------------------------------------------------------------
  const values = useSwipeValues();
  const stack = useRef<CardStackHandle>(null);
  const [entering, setEntering] = useState<{
    id: string;
    from: SwipeDirection;
  } | null>(null);

  const openReview = useCallback(
    () => navigation.navigate('Review'),
    [navigation],
  );
  const { swipe, undo: undoLast } = deck;
  const onSwiped = useCallback(
    (card: DeckCard, direction: SwipeDirection) => {
      if (swipe(card, direction) === 'review') {
        openReview();
      }
    },
    [swipe, openReview],
  );
  const undo = useCallback(() => {
    const entry = undoLast();
    if (entry !== null) {
      noteInteraction();
      haptics.selection();
      setEntering(entry);
    }
  }, [undoLast]);

  // ---- layout ------------------------------------------------------------
  const [area, setArea] = useState<{ width: number; height: number } | null>(
    null,
  );
  const onBodyLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea(previous =>
      previous?.width === width && previous.height === height
        ? previous
        : { width, height },
    );
  }, []);
  const cardSize = useMemo(() => {
    if (area === null) {
      return null;
    }
    const height = Math.min(
      Math.max(MIN_CARD_HEIGHT, area.height - MIN_CONTROLS_HEIGHT),
      area.width / CARD_ASPECT,
    );
    return { width: Math.min(area.width, height * CARD_ASPECT), height };
  }, [area]);

  // ---- peek (the whole photo, full screen) ---------------------------------
  const [peek, setPeek] = useState<Peek | null>(null);
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const stage = useRef<React.ComponentRef<typeof View>>(null);
  const measureCard = useCallback(
    (done: (geometry: PeekGeometry | null) => void) => {
      const rootView = root.current;
      const stageView = stage.current;
      if (rootView === null || stageView === null || cardSize === null) {
        done(null);
        return;
      }
      rootView.measure((_x, _y, width, height) =>
        // The card is centered in the stage, at its top.
        stageView.measureLayout(
          rootView,
          (x, y, stageWidth) =>
            done({
              frame: {
                x: x + (stageWidth - cardSize.width) / 2,
                y,
                ...cardSize,
              },
              screen: { width, height },
            }),
          () => done(null),
        ),
      );
    },
    [cardSize],
  );
  const openPeek = useCallback(
    (card: PhotoCard) =>
      measureCard(geometry => {
        if (geometry !== null) {
          setPeek({ card, ...geometry });
        }
      }),
    [measureCard],
  );
  const closePeek = useCallback(() => setPeek(null), []);

  // ---- sheets & navigation -------------------------------------------------
  const [downloadSheet, setDownloadSheet] = useState(false);
  const openDownload = useCallback(() => setDownloadSheet(true), []);
  const showGallery = useCallback(
    () => navigation.navigate('Gallery'),
    [navigation],
  );
  const showSettings = useCallback(
    () => navigation.navigate('Settings'),
    [navigation],
  );
  const swipeTop = useCallback(
    (direction: SwipeDirection) => stack.current?.swipe(direction),
    [],
  );

  const topCard = deck.cards[0];
  const hasCards = topCard !== undefined;

  // ---- render --------------------------------------------------------------
  const readable = access === null || canReadPhotos(access);
  if (access !== null && !readable) {
    return (
      <Screen style={styles.noAccess}>
        <NoPhotoAccess
          access={access}
          onRequestAccess={request}
          onOpenSystemSettings={openSettings}
        />
      </Screen>
    );
  }

  return (
    <View ref={root} style={styles.root} collapsable={false}>
      {/* Behind an open peek, screen readers must not reach the deck. */}
      <View
        style={styles.content}
        importantForAccessibility={
          peek !== null ? 'no-hide-descendants' : 'auto'
        }
      >
        <Screen>
          <DeckHeader
            onOpenGallery={showGallery}
            onOpenSettings={showSettings}
          />
          {/* Without cards, the deck itself says what the scan is doing. */}
          {hasCards ? (
            <ScanStrip onPause={pauseScan} onResume={resumeScan} />
          ) : null}
          {libraryEmpty ? (
            <EmptyState
              icon={Images}
              title="No photos yet"
              message="Photos you take or save show up here, ready to sort."
            />
          ) : (
            <>
              <View style={styles.body} onLayout={onBodyLayout}>
                <View
                  ref={stage}
                  collapsable={false}
                  style={[
                    styles.stage,
                    cardSize !== null
                      ? { height: cardSize.height }
                      : styles.stageUnmeasured,
                  ]}
                >
                  {cardSize === null ? null : (
                    <>
                      {hasCards ? null : (
                        <View style={[styles.emptySlot, cardSize]}>
                          <DeckState
                            deck={deck}
                            modelStatus={modelStatus}
                            onDownload={openDownload}
                          />
                        </View>
                      )}
                      {/* Stays mounted with no card left: the last one still
                      flies out over what comes next. */}
                      <CardStack
                        ref={stack}
                        cards={deck.cards}
                        width={cardSize.width}
                        height={cardSize.height}
                        values={values}
                        entering={entering}
                        onSwiped={onSwiped}
                        onPeek={openPeek}
                      />
                    </>
                  )}
                </View>
                {/* The space the card leaves, shared evenly around the buttons. */}
                <View style={cardSize !== null && styles.controls}>
                  <DeckActionBar
                    values={values}
                    sides={hasCards ? swipeSides(topCard) : PHOTO_SIDES}
                    canUndo={deck.canUndo}
                    disabled={!hasCards}
                    onSwipe={swipeTop}
                    onUndo={undo}
                  />
                </View>
              </View>
              <ReviewBar
                marked={marked}
                bytes={deck.markedTotal.bytes}
                showHint={topCard?.kind === 'photo'}
                onReview={openReview}
              />
            </>
          )}
        </Screen>
      </View>
      {/* Over the content, touch-through: a tint rising from the edges. */}
      <EdgeGlow values={values} />
      <PeekOverlay peek={peek} measure={measureCard} onClosed={closePeek} />
      <ModelDownloadSheet
        visible={downloadSheet}
        onClose={() => setDownloadSheet(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create(theme => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  content: { flex: 1 },
  noAccess: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
  },
  body: {
    flex: 1,
    marginTop: theme.spacing.xxl,
    marginHorizontal: theme.spacing.lg,
  },
  stage: { alignItems: 'center' },
  stageUnmeasured: { flex: 1 },
  controls: {
    flex: 1,
    justifyContent: 'center',
    // The next card peeks out below the top one: center under it.
    paddingTop: STACK_LAYOUT[1].translateY,
  },
  emptySlot: { alignSelf: 'center' },
}));

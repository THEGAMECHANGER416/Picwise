import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';
import { useShallow } from 'zustand/react/shallow';

import type { RootStackScreenProps } from '@/app/navigation/types';
import { usePreload } from '@/app/navigation/usePreload';
import { EmptyState, Screen, Skeleton } from '@/components';
import { Images } from '@/components/icons';
import { ModelDownloadSheet } from '@/features/classifier/components/ModelDownloadSheet';
import { useModelStatus } from '@/features/classifier/modelStore';
import type { MonthSummary } from '@/features/gallery/api/mediaLibrary';
import { NoPhotoAccess } from '@/features/gallery/components/GalleryStates';
import {
  canReadPhotos,
  usePhotoAccess,
} from '@/features/permissions/usePhotoAccess';
import { useDecisionsStore } from '@/features/scan/decisionsStore';
import { noteInteraction } from '@/features/scan/interactionGate';
import type { MonthKey } from '@/features/scan/months';
import {
  pauseScan,
  resumeScan,
  setScanFocus,
  useScanStatus,
} from '@/features/scan/scanEngine';
import { isSettled } from '@/features/scan/scanRecord';
import { useScanResultsStore } from '@/features/scan/scanResultsStore';
import { haptics } from '@/lib/haptics';

import { CardStack, type CardStackHandle } from './components/CardStack';
import { DeckActionBar } from './components/DeckActionBar';
import { DeckHeader } from './components/DeckHeader';
import {
  ModelNeededState,
  MonthDoneState,
  PausedState,
  ScanningState,
} from './components/DeckStates';
import { EdgeGlow } from './components/EdgeGlow';
import { MonthSheet } from './components/MonthSheet';
import {
  type Peek,
  type PeekGeometry,
  PeekOverlay,
} from './components/PeekOverlay';
import { ReviewBar } from './components/ReviewBar';
import { ScanStrip } from './components/ScanStrip';
import { type DeckCard, pendingClutter } from './deckModel';
import {
  STACK_LAYOUT,
  type SwipeDirection,
  type SwipeValues,
} from './swipeMotion';
import { useDeck } from './useDeck';
import { useMonthProgress } from './useMonthProgress';

type Props = RootStackScreenProps<'Deck'>;

/** Card size: the free space, at most a 3:4 portrait. */
const CARD_ASPECT = 3 / 4;
/** Least height for the buttons and the stacked cards peeking out above. */
const MIN_CONTROLS_HEIGHT = 136;
/** In a very short window (landscape, split screen): never zero or negative. */
const MIN_CARD_HEIGHT = 96;

function useSwipeValues(): SwipeValues {
  const glow = useSharedValue(0);
  return useMemo(() => ({ glow }), [glow]);
}

/**
 * The month to suggest after `month` is done: an older one with cards
 * waiting, else one not fully scanned. Reads every month's results, so it
 * only subscribes while asked (`months` non-null: the done state is shown).
 */
function useNextMonth(
  months: readonly MonthSummary[] | null,
  month: MonthKey | null,
): MonthKey | null {
  const byMonth = useScanResultsStore(s => (months ? s.byMonth : null));
  const kept = useDecisionsStore(s => (months ? s.kept : null));
  const marked = useDecisionsStore(s => (months ? s.marked : null));
  return useMemo(() => {
    if (!months || !byMonth || !kept || !marked) {
      return null;
    }
    if (month === null) {
      return null;
    }
    const now = Date.now();
    const isDecided = (id: string) => kept.has(id) || marked.has(id);
    // By key ('YYYY-MM' sorts by date): `month` may be gone from the list
    // (all its photos deleted).
    const older = months.filter(m => m.month < month);
    // Prefer one with cards waiting, then one not fully scanned.
    const withCards = older.find(
      m => pendingClutter(byMonth[m.month], isDecided, now).size > 0,
    );
    const unscanned = older.find(m => {
      const records = byMonth[m.month] ?? {};
      return Object.values(records).filter(isSettled).length < m.count;
    });
    return (withCards ?? unscanned ?? older[0])?.month ?? null;
  }, [months, month, byMonth, kept, marked]);
}

/**
 * Home: the swipe deck. The background scan fills it with the month's likely
 * clutter, one card per photo: swipe left to mark it for deletion, right to
 * keep it. Nothing is deleted here; marked photos wait in Review for one
 * batch confirmation.
 */
export function DeckScreen({ navigation }: Props) {
  usePreload('Review', 'Gallery', 'Settings');
  const { access, request, openSettings } = usePhotoAccess();
  const { status: modelStatus } = useModelStatus();
  const scan = useScanStatus(
    useShallow(s => ({
      phase: s.phase,
      pauseReason: s.pauseReason,
      current: s.current,
      focus: s.focus,
      months: s.months,
      error: s.error,
    })),
  );
  const months = scan.months;

  // ---- month -------------------------------------------------------------
  // Not subscribed to every month's results: each scanned photo would
  // re-render the screen (mid-swipe). Only the month on screen is read live.
  const kept = useDecisionsStore(s => s.kept);
  const marked = useDecisionsStore(s => s.marked);
  const month = scan.focus;

  // First open: the newest month with clutter to swipe, else the newest.
  const pickedInitial = useRef(false);
  useEffect(() => {
    if (pickedInitial.current || months === null || months.length === 0) {
      return;
    }
    pickedInitial.current = true;
    if (scan.focus !== null && months.some(m => m.month === scan.focus)) {
      return;
    }
    const { byMonth } = useScanResultsStore.getState();
    const now = Date.now();
    const isDecided = (id: string) => kept.has(id) || marked.has(id);
    const withClutter = months.find(
      m => pendingClutter(byMonth[m.month], isDecided, now).size > 0,
    );
    setScanFocus((withClutter ?? months[0]!).month);
  }, [months, kept, marked, scan.focus]);

  const deck = useDeck(month);
  const progress = useMonthProgress(month);

  // ---- swipes ------------------------------------------------------------
  const values = useSwipeValues();
  const stack = useRef<CardStackHandle>(null);
  const [entering, setEntering] = useState<{
    id: string;
    from: SwipeDirection;
  } | null>(null);

  const { decide, undo: undoLast } = deck;
  const onSwiped = useCallback(
    (card: DeckCard, direction: SwipeDirection) => {
      decide(card, direction === 'left' ? 'delete' : 'keep');
    },
    [decide],
  );
  const undo = useCallback(() => {
    const entry = undoLast();
    if (entry !== null) {
      noteInteraction();
      haptics.selection();
      setEntering({
        id: entry.id,
        from: entry.decision === 'delete' ? 'left' : 'right',
      });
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
    (card: DeckCard) =>
      measureCard(geometry => {
        if (geometry !== null) {
          setPeek({ card, ...geometry });
        }
      }),
    [measureCard],
  );
  const closePeek = useCallback(() => setPeek(null), []);

  // ---- sheets & navigation -------------------------------------------------
  const [monthSheet, setMonthSheet] = useState(false);
  const [downloadSheet, setDownloadSheet] = useState(false);
  const openReview = useCallback(
    () => navigation.navigate('Review'),
    [navigation],
  );
  const showGallery = useCallback(
    () => navigation.navigate('Gallery'),
    [navigation],
  );
  const showSettings = useCallback(
    () => navigation.navigate('Settings'),
    [navigation],
  );
  const openMonthSheet = useCallback(() => setMonthSheet(true), []);
  const swipeLeft = useCallback(() => stack.current?.swipe('left'), []);
  const swipeRight = useCallback(() => stack.current?.swipe('right'), []);
  const selectMonth = useCallback((next: MonthKey) => {
    setMonthSheet(false);
    setEntering(null);
    setScanFocus(next);
  }, []);

  const markedHere = useMemo(() => {
    let count = 0;
    let bytes = 0;
    for (const entry of marked.values()) {
      if (entry.month === month) {
        count += 1;
        bytes += entry.photo.sizeBytes;
      }
    }
    return { count, bytes };
  }, [marked, month]);
  const markedBytes = useMemo(() => {
    let bytes = 0;
    for (const entry of marked.values()) {
      bytes += entry.photo.sizeBytes;
    }
    return bytes;
  }, [marked]);

  const hasCards = deck.cards.length > 0;
  // A month with no photos left (all deleted) is no longer listed: it is
  // done too, or the deck would wait on it forever.
  const monthEmptied =
    months !== null && month !== null && !months.some(m => m.month === month);
  const monthComplete =
    monthEmptied ||
    (progress !== null &&
      progress.total > 0 &&
      progress.done >= progress.total);
  const nextMonth = useNextMonth(
    !hasCards && monthComplete ? months : null,
    month,
  );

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

  let empty: React.ReactNode = null;
  if (!hasCards && month !== null) {
    if (monthComplete) {
      empty = (
        <MonthDoneState
          month={month}
          markedCount={markedHere.count}
          markedBytes={markedHere.bytes}
          nextMonth={nextMonth}
          onReview={openReview}
          onNextMonth={selectMonth}
        />
      );
    } else if (modelStatus?.state !== 'ready') {
      empty = (
        <ModelNeededState
          status={modelStatus}
          onDownload={() => setDownloadSheet(true)}
        />
      );
    } else if (scan.phase === 'paused' && scan.pauseReason !== null) {
      empty = (
        <PausedState
          month={month}
          started={(progress?.done ?? 0) > 0}
          reason={scan.pauseReason}
          errorMessage={
            scan.pauseReason === 'error' ? scan.error?.userMessage : undefined
          }
          onResume={resumeScan}
        />
      );
    } else {
      empty = (
        <ScanningState
          month={month}
          done={progress?.done ?? 0}
          total={progress?.total ?? 0}
        />
      );
    }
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
            month={month}
            onPickMonth={openMonthSheet}
            onOpenGallery={showGallery}
            onOpenSettings={showSettings}
          />
          <ScanStrip status={scan} onPause={pauseScan} onResume={resumeScan} />
          {months !== null && months.length === 0 ? (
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
                  {cardSize === null || months === null || month === null ? (
                    <Skeleton width="100%" height="100%" radius="xl" />
                  ) : (
                    <>
                      {hasCards ? null : (
                        <View style={[styles.emptySlot, cardSize]}>
                          {empty}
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
                    canUndo={deck.canUndo}
                    disabled={!hasCards}
                    onDelete={swipeLeft}
                    onKeep={swipeRight}
                    onUndo={undo}
                  />
                </View>
              </View>
              <ReviewBar
                marked={marked}
                bytes={markedBytes}
                showHint={hasCards}
                // The month-done panel has its own, bigger Review button. Still
                // shown when other months add to the total it mentions.
                hidden={
                  !hasCards &&
                  monthComplete &&
                  markedHere.count > 0 &&
                  markedHere.count === marked.size
                }
                onReview={openReview}
              />
            </>
          )}
        </Screen>
      </View>
      {/* Over the content, touch-through: a tint rising from the edges. */}
      <EdgeGlow values={values} />
      <PeekOverlay peek={peek} measure={measureCard} onClosed={closePeek} />
      {months !== null ? (
        <MonthSheet
          visible={monthSheet}
          months={months}
          selected={month}
          scanning={scan.current}
          onSelect={selectMonth}
          onClose={() => setMonthSheet(false)}
        />
      ) : null}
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

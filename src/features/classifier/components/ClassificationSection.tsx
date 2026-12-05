import React, { useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Text } from '@/components';
import { RotateCcw, Sparkles } from '@/components/icons';
import type { Photo } from '@/features/gallery/api/mediaLibrary';

import type { ModelStatus } from '../api/modelFiles';
import type { Classification } from '../classifier';
import { CLUTTER_THRESHOLD } from '../clutterScore';
import { IMAGE_SIZES } from '../imageSizes';
import {
  describeProgress,
  downloadFraction,
  formatPercent,
} from '../modelStatusText';
import { useModelStatus } from '../modelStore';
import {
  KIND_LABELS,
  KINDS,
  QUALITY_LABELS,
  type Subtype,
  SUBTYPE_LABELS,
} from '../questions';
import {
  type ClassificationEntry,
  useClassification,
} from '../useClassification';
import { MeterBar } from './MeterBar';
import { ModelDownloadSheet } from './ModelDownloadSheet';

export interface ClassificationSectionProps {
  /** The photo on screen; undefined while the viewer has none. */
  photo: Photo | undefined;
}

const PHASE_TEXT: Record<string, string> = {
  preparing: 'Preparing photo…',
  'loading-model': 'Loading AI model…',
  analyzing: 'Analyzing…',
};

/**
 * "AI analysis" block of the photo details panel: offers the model download,
 * runs the on-device classifier for the current photo, and shows its answers.
 */
export function ClassificationSection({ photo }: ClassificationSectionProps) {
  const { status } = useModelStatus();
  const { entry, run } = useClassification(photo);
  const [sheetVisible, setSheetVisible] = useState(false);

  if (status === null || photo === undefined) {
    return null;
  }

  const paths = status.paths;
  const classify = () => {
    if (paths) {
      run(paths);
    } else {
      setSheetVisible(true);
    }
  };

  return (
    <View style={styles.root}>
      <Text variant="overline" color="tertiary" accessibilityRole="header">
        AI analysis
      </Text>
      <Body entry={entry} status={status} onClassify={classify} />
      <ModelDownloadSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
      />
    </View>
  );
}

function Body({
  entry,
  status,
  onClassify,
}: {
  entry: ClassificationEntry | undefined;
  status: ModelStatus;
  onClassify: () => void;
}) {
  if (entry?.phase === 'done') {
    return (
      <>
        <ResultView result={entry.result} />
        {status.state === 'ready' ? (
          <Button
            label="Analyze again"
            icon={RotateCcw}
            variant="ghost"
            size="sm"
            onPress={onClassify}
            style={styles.again}
          />
        ) : null}
      </>
    );
  }

  if (entry && entry.phase !== 'error') {
    return (
      <View style={styles.block}>
        <Button label="Analyze photo" loading onPress={onClassify} fullWidth />
        <Text variant="caption" color="secondary" align="center">
          {PHASE_TEXT[entry.phase]}
        </Text>
      </View>
    );
  }

  const progress = describeProgress(status);
  if (progress !== null) {
    return (
      <View style={styles.block}>
        <Text variant="body" color="secondary" tabular>
          {progress}
        </Text>
        <MeterBar
          value={status.state === 'verifying' ? 1 : downloadFraction(status)}
          tone={status.waitingForNetwork ? 'muted' : 'primary'}
        />
        <Text variant="caption" color="tertiary">
          You can analyze photos once the model is ready.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.block}>
      {entry?.phase === 'error' ? (
        <Text variant="body" color="danger">
          {entry.error.userMessage}
        </Text>
      ) : null}
      {status.state === 'failed' && status.error ? (
        <Text variant="body" color="danger">
          {status.error.userMessage}
        </Text>
      ) : null}
      {status.state !== 'ready' ? (
        <Text variant="caption" color="tertiary">
          Sorts photos into camera photos, screenshots, graphics and documents,
          says what's in them and how likely they are clutter. Runs on your
          phone after a one-time download.
        </Text>
      ) : null}
      <Button
        label={entry?.phase === 'error' ? 'Try again' : 'Analyze photo'}
        icon={Sparkles}
        fullWidth
        onPress={onClassify}
      />
    </View>
  );
}

/** Subtypes shown as bars (the most likely ones); every one in dev builds. */
const SHOWN_SUBTYPES = __DEV__ ? Infinity : 3;

function ProbabilityRow({
  label,
  value,
  highlighted,
}: {
  label: string;
  value: number;
  highlighted: boolean;
}) {
  return (
    <View
      style={styles.meterRow}
      accessible
      accessibilityLabel={`${label}: ${formatPercent(value)}`}
    >
      <View style={styles.meterLabel}>
        <Text variant="caption" color="secondary">
          {label}
        </Text>
        <Text variant="caption" color="tertiary" tabular>
          {formatPercent(value)}
        </Text>
      </View>
      <MeterBar value={value} tone={highlighted ? 'primary' : 'muted'} />
    </View>
  );
}

function ResultView({ result }: { result: Classification }) {
  const { kind, subtype, quality, clutter } = result;
  const subtypeLabels = SUBTYPE_LABELS[kind.label] as Record<string, string>;
  const topSubtypes = Object.keys(subtypeLabels)
    .map(key => ({ key, value: subtype.probabilities[key as Subtype] ?? 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, SHOWN_SUBTYPES);
  const likelyClutter = clutter.probability >= CLUTTER_THRESHOLD;
  const verdict = likelyClutter ? 'Likely clutter' : 'Worth keeping';
  const reasons = clutter.reasons.join(' · ');

  return (
    <View style={styles.block}>
      <View style={styles.headline}>
        <Text variant="heading" style={styles.headlineText}>
          {KIND_LABELS[kind.label]} › {subtypeLabels[subtype.label]}
        </Text>
        <Text variant="bodyStrong" color="secondary" tabular>
          {formatPercent(subtype.probability)}
        </Text>
      </View>
      {KINDS.map(key => (
        <ProbabilityRow
          key={key}
          label={KIND_LABELS[key]}
          value={kind.probabilities[key]}
          highlighted={key === kind.label}
        />
      ))}
      <Text variant="overline" color="tertiary" style={styles.subheading}>
        What's in it
      </Text>
      {topSubtypes.map(({ key, value }) => (
        <ProbabilityRow
          key={key}
          label={subtypeLabels[key]!}
          value={value}
          highlighted={key === subtype.label}
        />
      ))}
      {quality !== null ? (
        <Text variant="caption" color="secondary">
          Photo quality: {QUALITY_LABELS[quality.label]}{' '}
          {formatPercent(quality.probabilities[quality.label])}
        </Text>
      ) : null}

      <View
        style={styles.clutter}
        accessible
        accessibilityLabel={`${verdict}. Clutter probability ${formatPercent(
          clutter.probability,
        )}${reasons ? `. ${reasons}` : ''}`}
      >
        <View style={styles.meterLabel}>
          <Text
            variant="bodyStrong"
            color={likelyClutter ? 'warning' : 'success'}
          >
            {verdict}
          </Text>
          <Text variant="caption" color="tertiary" tabular>
            Clutter {formatPercent(clutter.probability)}
          </Text>
        </View>
        {reasons ? (
          <Text variant="caption" color="secondary">
            {reasons}
          </Text>
        ) : null}
        <MeterBar
          value={clutter.probability}
          tone={likelyClutter ? 'warning' : 'muted'}
        />
      </View>
      {__DEV__ ? (
        <Text variant="caption" color="tertiary" tabular>
          {result.backend.toUpperCase()} ·{' '}
          {IMAGE_SIZES[result.imageSize].maxDimension} px · {result.durationMs}{' '}
          ms · {result.inputTokens} tokens · model said{' '}
          {KIND_LABELS[topKey(kind.modelProbabilities)]}{' '}
          {formatPercent(
            kind.modelProbabilities[topKey(kind.modelProbabilities)],
          )}
        </Text>
      ) : null}
    </View>
  );
}

function topKey<K extends string>(probabilities: Record<K, number>): K {
  const keys = Object.keys(probabilities) as K[];
  return keys.reduce((best, k) =>
    probabilities[k] > probabilities[best] ? k : best,
  );
}

const styles = StyleSheet.create(theme => ({
  root: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  block: { gap: theme.spacing.sm },
  headline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  headlineText: { flexShrink: 1 },
  subheading: { paddingTop: theme.spacing.xs },
  meterRow: { gap: theme.spacing.xs },
  meterLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  clutter: { gap: theme.spacing.xs, paddingTop: theme.spacing.sm },
  again: { alignSelf: 'flex-start' },
}));

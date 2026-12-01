import React, { useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, Text } from '@/components';
import { RotateCcw, Sparkles } from '@/components/icons';

import type { ModelStatus } from '../api/modelFiles';
import type { Classification } from '../classifier';
import {
  describeProgress,
  downloadFraction,
  formatPercent,
} from '../modelStatusText';
import { useModelStatus } from '../modelStore';
import { CATEGORIES, CATEGORY_LABELS, CLUTTER_THRESHOLD } from '../questions';
import {
  type ClassificationEntry,
  useClassification,
} from '../useClassification';
import { MeterBar } from './MeterBar';
import { ModelDownloadSheet } from './ModelDownloadSheet';

export interface ClassificationSectionProps {
  /** The photo on screen; undefined while the viewer has none. */
  photoId: string | undefined;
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
export function ClassificationSection({ photoId }: ClassificationSectionProps) {
  const { status } = useModelStatus();
  const { entry, run } = useClassification(photoId);
  const [sheetVisible, setSheetVisible] = useState(false);

  if (status === null || photoId === undefined) {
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
          Sorts photos into screenshots, camera photos and documents, and spots
          clutter. Runs on your phone after a one-time download.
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

function ResultView({ result }: { result: Classification }) {
  const { category, clutterProbability } = result;
  const likelyClutter = clutterProbability >= CLUTTER_THRESHOLD;
  return (
    <View style={styles.block}>
      <View style={styles.headline}>
        <Text variant="heading">{CATEGORY_LABELS[category.label]}</Text>
        <Text variant="bodyStrong" color="secondary" tabular>
          {formatPercent(category.probabilities[category.label])}
        </Text>
      </View>
      {CATEGORIES.map(key => (
        <View
          key={key}
          style={styles.meterRow}
          accessible
          accessibilityLabel={`${CATEGORY_LABELS[key]}: ${formatPercent(
            category.probabilities[key],
          )}`}
        >
          <View style={styles.meterLabel}>
            <Text variant="caption" color="secondary">
              {CATEGORY_LABELS[key]}
            </Text>
            <Text variant="caption" color="tertiary" tabular>
              {formatPercent(category.probabilities[key])}
            </Text>
          </View>
          <MeterBar
            value={category.probabilities[key]}
            tone={key === category.label ? 'primary' : 'muted'}
          />
        </View>
      ))}

      <View
        style={styles.clutter}
        accessible
        accessibilityLabel={`${
          likelyClutter ? 'Likely clutter' : 'Worth keeping'
        }. Clutter probability ${formatPercent(clutterProbability)}`}
      >
        <View style={styles.meterLabel}>
          <Text
            variant="bodyStrong"
            color={likelyClutter ? 'warning' : 'success'}
          >
            {likelyClutter ? 'Likely clutter' : 'Worth keeping'}
          </Text>
          <Text variant="caption" color="tertiary" tabular>
            Clutter {formatPercent(clutterProbability)}
          </Text>
        </View>
        <MeterBar
          value={clutterProbability}
          tone={likelyClutter ? 'warning' : 'muted'}
        />
      </View>
      {__DEV__ ? (
        <Text variant="caption" color="tertiary" tabular>
          {result.backend.toUpperCase()} · {result.durationMs} ms ·{' '}
          {result.inputTokens} tokens
        </Text>
      ) : null}
    </View>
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
  },
  meterRow: { gap: theme.spacing.xs },
  meterLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  clutter: { gap: theme.spacing.xs, paddingTop: theme.spacing.sm },
  again: { alignSelf: 'flex-start' },
}));

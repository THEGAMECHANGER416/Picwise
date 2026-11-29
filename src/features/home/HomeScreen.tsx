import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { RootStackScreenProps } from '@/app/navigation/types';
import {
  Banner,
  Button,
  Card,
  IconButton,
  ScrollScreen,
  SectionHeader,
  Skeleton,
  SkeletonGroup,
  Text,
} from '@/components';
import { Images, Settings, Sparkles, Trash2 } from '@/components/icons';
import { ThemeSwitcher } from '@/features/settings/ThemeSwitcher';

type Props = RootStackScreenProps<'Home'>;

const STATS = [
  { label: 'Photos', value: '12,480' },
  { label: 'Used', value: '38.6 GB' },
  { label: 'Clutter', value: '1,204' },
] as const;

/**
 * Temporary design-system preview (checkpoint 1). Replaced by onboarding +
 * gallery in checkpoint 2. Deliberately subscribes to nothing.
 */
export function HomeScreen(_props: Props) {
  return (
    <ScrollScreen contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.wordmark}>
          <Text variant="title">picwise</Text>
          <View style={styles.dot} />
        </View>
        <IconButton
          icon={Settings}
          accessibilityLabel="Settings"
          onPress={() => {}}
        />
      </View>

      <View style={styles.hero}>
        <Text variant="overline" color="tertiary">
          Storage check
        </Text>
        <Text variant="display">
          Free up{' '}
          <Text variant="display" color="brand">
            4.2 GB
          </Text>
          {'\n'}without losing a memory
        </Text>
      </View>

      <Card style={styles.statsCard}>
        <View style={styles.statsRow}>
          {STATS.map((stat, i) => (
            <React.Fragment key={stat.label}>
              {i > 0 ? <View style={styles.statDivider} /> : null}
              <View style={styles.stat}>
                <Text variant="heading" tabular>
                  {stat.value}
                </Text>
                <Text variant="caption" color="tertiary">
                  {stat.label}
                </Text>
              </View>
            </React.Fragment>
          ))}
        </View>
        <Button
          label="Review suggestions"
          icon={Sparkles}
          size="lg"
          fullWidth
          onPress={() => {}}
        />
      </Card>

      <Banner
        tone="info"
        title="You've shared some photos"
        message="Allow access to all photos to find more clutter."
        action={{ label: 'Allow all', onPress: () => {} }}
      />

      <SectionHeader title="Buttons" variant="rule" />
      <View style={styles.row}>
        <Button
          label="Browse"
          icon={Images}
          variant="secondary"
          onPress={() => {}}
        />
        <Button label="Outline" variant="outline" onPress={() => {}} />
        <Button label="Ghost" variant="ghost" onPress={() => {}} />
      </View>
      <View style={styles.row}>
        <Button
          label="Delete 24"
          icon={Trash2}
          variant="danger"
          onPress={() => {}}
        />
        <Button label="Keep" size="sm" variant="secondary" onPress={() => {}} />
        <Button label="Saving" size="sm" loading onPress={() => {}} />
      </View>

      <SectionHeader title="Appearance" variant="rule" />
      <ThemeSwitcher />

      <SectionHeader title="Loading" variant="rule" />
      <SkeletonGroup style={styles.row}>
        <Skeleton width={104} height={104} radius="md" />
        <Skeleton width={104} height={104} radius="md" />
        <Skeleton width={104} height={104} radius="md" />
      </SkeletonGroup>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create(theme => ({
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxxl,
    gap: theme.spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wordmark: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginBottom: 7,
    backgroundColor: theme.colors.primary,
  },
  hero: { gap: theme.spacing.sm },
  statsCard: { gap: theme.spacing.lg },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: theme.spacing.xxs },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: theme.colors.borderStrong,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
}));

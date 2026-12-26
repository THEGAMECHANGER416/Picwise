import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type RootStackParamList = {
  // Onboarding
  Welcome: undefined;
  PhotoAccess: undefined;
  // Main
  /** Home: the swipe deck. */
  Deck: undefined;
  /** Photos swiped left, waiting for one batch delete. */
  Review: undefined;
  Gallery: undefined;
  /** Opens at this photo; the viewer pages through the shared gallery list. */
  PhotoViewer: { photoId: string };
  Settings: undefined;
};

export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

// Types `useNavigation()` globally so callers don't need to pass generics.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}

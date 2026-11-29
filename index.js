/**
 * @format
 */

// Must be first: configures Unistyles before any StyleSheet is created.
import '@/theme/unistyles';

import { AppRegistry } from 'react-native';
import { enableFreeze } from 'react-native-screens';

import { App } from '@/app/App';
import { installGlobalErrorHandler } from '@/app/errors/globalErrorHandler';

import { name as appName } from './app.json';

installGlobalErrorHandler();

// Suspend rendering of screens that are not visible (e.g. the gallery under the
// photo viewer), so background screens never re-render on store updates.
enableFreeze(true);

AppRegistry.registerComponent(appName, () => App);

/**
 * @format
 */

// Must be first: configures Unistyles before any StyleSheet is created.
import '@/theme/unistyles';

import { AppRegistry } from 'react-native';
import { enableFreeze } from 'react-native-screens';

import { App } from '@/app/App';
import { installGlobalErrorHandler } from '@/app/errors/globalErrorHandler';
import { keepAliveTask } from '@/features/scan/scanEngine';

import { name as appName } from './app.json';

installGlobalErrorHandler();

// Suspend rendering of screens that are not visible (e.g. the gallery under the
// photo viewer), so background screens never re-render on store updates.
enableFreeze(true);

AppRegistry.registerComponent(appName, () => App);

// Keeps JS timers running while a scan continues with the app minimized
// (started by ScanServiceModule.kt; ends when the scan stops).
AppRegistry.registerHeadlessTask('PicwiseScanKeepAlive', () => keepAliveTask);

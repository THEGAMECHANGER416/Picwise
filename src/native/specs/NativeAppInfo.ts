import { type TurboModule, TurboModuleRegistry } from 'react-native';

/**
 * Codegen spec for AppInfoModule.kt: build metadata from Android BuildConfig
 * (versionName/versionCode are derived from package.json by Gradle).
 */
export interface Spec extends TurboModule {
  getConstants(): {
    versionName: string;
    versionCode: number;
    isDebug: boolean;
    /** Max clock of each core in kHz, by core index; 0 when unknown. */
    cpuMaxFrequencies: number[];
  };
}

export default TurboModuleRegistry.getEnforcing<Spec>('PicwiseAppInfo');

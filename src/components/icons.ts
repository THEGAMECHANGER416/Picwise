/**
 * Icon registry. Metro does not tree-shake, so importing from the
 * `lucide-react-native` barrel would bundle all ~1,500 icons (~17 MB source).
 * Deep-import each icon here and use it via `import { Settings } from '@/components/icons'`.
 * (Enforced by ESLint: value imports from the barrel are disallowed.)
 *
 * Browse names at https://lucide.dev/icons (kebab-case file = icon slug).
 */
export type { LucideIcon } from 'lucide-react-native';
export { default as BadgeCheck } from 'lucide-react-native/icons/badge-check';
export { default as BatteryLow } from 'lucide-react-native/icons/battery-low';
export { default as Bug } from 'lucide-react-native/icons/bug';
export { default as Calendar } from 'lucide-react-native/icons/calendar';
export { default as Check } from 'lucide-react-native/icons/check';
export { default as CheckCheck } from 'lucide-react-native/icons/check-check';
export { default as ChevronLeft } from 'lucide-react-native/icons/chevron-left';
export { default as ChevronRight } from 'lucide-react-native/icons/chevron-right';
export { default as ChevronUp } from 'lucide-react-native/icons/chevron-up';
export { default as CircleAlert } from 'lucide-react-native/icons/circle-alert';
export { default as CircleCheck } from 'lucide-react-native/icons/circle-check';
export { default as CloudOff } from 'lucide-react-native/icons/cloud-off';
export { default as Copy } from 'lucide-react-native/icons/copy';
export { default as Cpu } from 'lucide-react-native/icons/cpu';
export { default as Download } from 'lucide-react-native/icons/download';
export { default as FileImage } from 'lucide-react-native/icons/file-image';
export { default as Folder } from 'lucide-react-native/icons/folder';
export { default as HardDrive } from 'lucide-react-native/icons/hard-drive';
export { default as Heart } from 'lucide-react-native/icons/heart';
export { default as Images } from 'lucide-react-native/icons/images';
export { default as Info } from 'lucide-react-native/icons/info';
export { default as Layers } from 'lucide-react-native/icons/layers';
export { default as ListChecks } from 'lucide-react-native/icons/list-checks';
export { default as Lock } from 'lucide-react-native/icons/lock';
export { default as Pause } from 'lucide-react-native/icons/pause';
export { default as Play } from 'lucide-react-native/icons/play';
export { default as RotateCcw } from 'lucide-react-native/icons/rotate-ccw';
export { default as Ruler } from 'lucide-react-native/icons/ruler';
export { default as ScanSearch } from 'lucide-react-native/icons/scan-search';
export { default as Settings } from 'lucide-react-native/icons/settings';
export { default as ShieldAlert } from 'lucide-react-native/icons/shield-alert';
export { default as ShieldCheck } from 'lucide-react-native/icons/shield-check';
export { default as Smartphone } from 'lucide-react-native/icons/smartphone';
export { default as Sparkles } from 'lucide-react-native/icons/sparkles';
export { default as SunMoon } from 'lucide-react-native/icons/sun-moon';
export { default as Trash2 } from 'lucide-react-native/icons/trash-2';
export { default as TriangleAlert } from 'lucide-react-native/icons/triangle-alert';
export { default as Undo2 } from 'lucide-react-native/icons/undo-2';
export { default as WandSparkles } from 'lucide-react-native/icons/wand-sparkles';
export { default as X } from 'lucide-react-native/icons/x';

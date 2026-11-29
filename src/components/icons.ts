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
export { default as Bug } from 'lucide-react-native/icons/bug';
export { default as ChevronLeft } from 'lucide-react-native/icons/chevron-left';
export { default as ChevronRight } from 'lucide-react-native/icons/chevron-right';
export { default as CircleAlert } from 'lucide-react-native/icons/circle-alert';
export { default as CircleCheck } from 'lucide-react-native/icons/circle-check';
export { default as CloudOff } from 'lucide-react-native/icons/cloud-off';
export { default as Copy } from 'lucide-react-native/icons/copy';
export { default as ImageOff } from 'lucide-react-native/icons/image-off';
export { default as Images } from 'lucide-react-native/icons/images';
export { default as Info } from 'lucide-react-native/icons/info';
export { default as Lock } from 'lucide-react-native/icons/lock';
export { default as RotateCcw } from 'lucide-react-native/icons/rotate-ccw';
export { default as ScanSearch } from 'lucide-react-native/icons/scan-search';
export { default as Settings } from 'lucide-react-native/icons/settings';
export { default as ShieldCheck } from 'lucide-react-native/icons/shield-check';
export { default as Smartphone } from 'lucide-react-native/icons/smartphone';
export { default as Sparkles } from 'lucide-react-native/icons/sparkles';
export { default as SunMoon } from 'lucide-react-native/icons/sun-moon';
export { default as Trash2 } from 'lucide-react-native/icons/trash-2';
export { default as TriangleAlert } from 'lucide-react-native/icons/triangle-alert';

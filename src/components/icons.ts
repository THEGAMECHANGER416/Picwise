/**
 * Icon registry. Metro does not tree-shake, so importing from the
 * `lucide-react-native` barrel would bundle all ~1,500 icons (~17 MB source).
 * Deep-import each icon here and use it via `import { Settings } from '@/components/icons'`.
 * (Enforced by ESLint: value imports from the barrel are disallowed.)
 *
 * Browse names at https://lucide.dev/icons (kebab-case file = icon slug).
 */
export type { LucideIcon } from 'lucide-react-native';
export { default as CircleAlert } from 'lucide-react-native/icons/circle-alert';
export { default as CircleCheck } from 'lucide-react-native/icons/circle-check';
export { default as Images } from 'lucide-react-native/icons/images';
export { default as Info } from 'lucide-react-native/icons/info';
export { default as Settings } from 'lucide-react-native/icons/settings';
export { default as Sparkles } from 'lucide-react-native/icons/sparkles';
export { default as Trash2 } from 'lucide-react-native/icons/trash-2';
export { default as TriangleAlert } from 'lucide-react-native/icons/triangle-alert';

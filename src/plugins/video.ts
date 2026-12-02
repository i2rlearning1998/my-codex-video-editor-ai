// The first category plugin: Video, described from what the editor has today
// (its rail, its timeline, its export). It registers like any other.
import { DEFAULT_EDITOR_LAYOUT } from '../ui/editor-layout';
import type { CategoryPlugin } from './types';

export const VIDEO_CATEGORY: CategoryPlugin = {
  id: 'video',
  kind: 'category',
  name: { en: 'Video', hi: 'वीडियो' },
  version: 1,
  types: [
    { id: 'explainer', name: { en: 'Explainer', hi: 'एक्सप्लेनर' } },
    { id: 'reel', name: { en: 'Reel / Short', hi: 'रील / शॉर्ट' } },
    { id: 'promo', name: { en: 'Promo / Ad', hi: 'प्रोमो / विज्ञापन' } },
  ],
  layout: DEFAULT_EDITOR_LAYOUT,
  strip: 'timeline',
  exports: [
    { id: 'mp4', label: { en: 'MP4 video', hi: 'MP4 वीडियो' } },
    { id: 'webm', label: { en: 'WebM video', hi: 'WebM वीडियो' } },
  ],
  switches: [
    {
      id: 'ai-mode',
      label: { en: 'AI mode', hi: 'AI मोड' },
      defaultOn: true,
    },
    {
      id: 'camera',
      label: { en: 'Camera recording', hi: 'कैमरा रिकॉर्डिंग' },
      defaultOn: true,
    },
    {
      id: 'export-4k',
      label: { en: '4K export', hi: '4K एक्सपोर्ट' },
      defaultOn: true,
    },
  ],
  limits: [
    {
      id: 'exports-per-month',
      label: { en: 'Video exports per month', hi: 'हर महीने वीडियो एक्सपोर्ट' },
      unit: 'exports',
      defaultValue: null,
    },
    {
      id: 'max-duration',
      label: { en: 'Longest video', hi: 'सबसे लंबा वीडियो' },
      unit: 'seconds',
      defaultValue: null,
    },
  ],
  rules: [
    {
      id: 'scene-length',
      text: {
        en: 'Keep each scene short enough to read in one go.',
        hi: 'हर सीन इतना छोटा रखें कि एक बार में पढ़ा जा सके।',
      },
    },
  ],
  libraryKinds: [
    'shape',
    'background',
    'text',
    'template',
    'transition',
    'theme',
    'style',
    'sound',
    'video',
    'image',
    'font',
  ],
  agentTools: ['stock.search', 'voice.speak', 'voice.list'],
};

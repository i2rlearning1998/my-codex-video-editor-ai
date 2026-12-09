// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  EDITOR_KINDS,
  readEditorKind,
  showComingSoon,
} from '../../src/studio-mode/editor-kinds';
import { readStudioParams } from '../../src/studio-mode/params';

describe('editor kinds (M9)', () => {
  it('only the video editor is live, and no or unknown names mean video', () => {
    expect(
      Object.entries(EDITOR_KINDS)
        .filter(([, v]) => v.live)
        .map(([k]) => k),
    ).toEqual(['video']);
    expect(readEditorKind('')).toBe('video');
    expect(readEditorKind('?editor=deck')).toBe('deck');
    expect(readEditorKind('?editor=constructor')).toBe('video');
    expect(readEditorKind('?editor=toString')).toBe('video');
  });
  it('the studio params carry the kind and old links keep working', () => {
    expect(readStudioParams('?video=abcdef123456')?.editor).toBe('video');
    expect(readStudioParams('?video=abcdef123456&editor=sheet')?.editor).toBe(
      'sheet',
    );
  });
  it('a kind that is not ready shows a plain page with a way back', () => {
    showComingSoon('deck');
    expect(document.body.textContent).toContain(
      'Presentation editor is coming soon',
    );
    expect(document.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});

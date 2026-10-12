/**
 * @jest-environment node
 *
 * Phase 10 guard: every file that uses a Reanimated animation primitive directly has been
 * reviewed against DESIGN.md section 10.4 (Reduce Motion). A new file that does the same
 * fails here until it is reviewed and added to the list, so a screen can't slip in an
 * animation that ignores the system setting. Most animation should go through
 * useMotion() (src/motion/useMotion.ts), which applies the setting for you.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SRC = join(__dirname, '..', '..');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

const PRIMITIVES =
  /\b(withTiming|withSpring|withDelay|withRepeat|withSequence|FadeIn\w*|FadeOut\w*|Slide(In|Out)\w*|ZoomIn\w*|LinearTransition|LayoutAnimation)\b/;

/**
 * Reviewed files and how each honours Reduce Motion. A file marked 'reduced' must read
 * the setting; 'dim' files only change opacity on press, which section 10.1 keeps on.
 */
const REVIEWED: Record<string, 'reduced' | 'dim'> = {
  'motion/useMotion.ts': 'reduced',
  'components/ui/ExerciseCard.tsx': 'reduced',
  'components/ui/Spinner.tsx': 'reduced',
  'features/analysis/VolumeChart.tsx': 'reduced',
  'components/ui/SwipeToConfirm.tsx': 'reduced',
  'features/analysis/LineTrend.tsx': 'reduced',
  'features/analysis/PulseOrb.tsx': 'reduced',
  'components/ui/Pressable.tsx': 'dim',
};

const rel = (file: string) => relative(SRC, file).split(sep).join('/');

describe('Reduce Motion audit', () => {
  const users = walk(SRC)
    .filter((f) => PRIMITIVES.test(readFileSync(f, 'utf8')))
    .map(rel);

  it('knows every file that uses an animation primitive directly', () => {
    expect(users.sort()).toEqual(Object.keys(REVIEWED).sort());
  });

  it('has each reviewed file read the Reduce Motion setting', () => {
    for (const [file, kind] of Object.entries(REVIEWED)) {
      if (kind !== 'reduced') continue;
      const source = readFileSync(join(SRC, file), 'utf8');
      expect({ file, reads: /\breduced\b|ReduceMotion/.test(source) }).toEqual({
        file,
        reads: true,
      });
    }
  });

  it('keeps entering, exiting and layout animations on the motion helpers', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/\b(entering|exiting|layout)=\{([^}]*)\}/g)) {
        const value = m[2]!;
        // Allowed: nothing, a motion helper (m.*), the stagger helper, or a value that
        // is switched off when reduced.
        if (!/\bm\.|\bitem\(|\breduced|undefined|\banimate|\bgrow\b|\bpop\b/.test(value)) {
          offenders.push(`${rel(file)}: ${m[0]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

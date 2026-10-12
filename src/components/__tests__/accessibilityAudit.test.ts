/**
 * @jest-environment node
 *
 * Phase 10 guard for DESIGN.md section 9: "every icon-only button has an accessibility
 * label", and no text smaller than the 10px floor. It reads the source of every screen
 * and component, so a new button that screen readers can't name fails here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import ts from 'typescript';

const SRC = join(__dirname, '..', '..');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : walk(path);
    return name.endsWith('.tsx') ? [path] : [];
  });

const rel = (file: string) => relative(SRC, file).split(sep).join('/');

const tagName = (el: ts.JsxOpeningLikeElement) => el.tagName.getText();
const hasAttr = (el: ts.JsxOpeningLikeElement, name: string) =>
  el.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === name);

/** True when something under `node` gives a screen reader words: text, or a Text element. */
function hasVisibleText(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isJsxText(n) && n.getText().trim() !== '') found = true;
    // `{label}` style children: a value, not just an icon.
    else if (ts.isJsxExpression(n) && n.expression && !ts.isJsxElement(n.expression)) {
      const text = n.expression.getText();
      if (!/^\(?\s*(icon|<)/i.test(text) && !/Icon/.test(text)) found = true;
    } else if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const name = tagName(ts.isJsxElement(n) ? n.openingElement : n);
      if (/(^|\.)(Text|CrossfadeText|AnimatedText)$/.test(name)) found = true;
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(node, visit);
  return found;
}

const PRESSABLES = new Set(['PressableDim', 'Pressable', 'AnimatedPressable', 'TouchableOpacity']);

function pressablesWithoutName(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const offenders: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const opening = ts.isJsxElement(n) ? n.openingElement : n;
      if (PRESSABLES.has(tagName(opening))) {
        const named = hasAttr(opening, 'accessibilityLabel') || hasAttr(opening, 'aria-label');
        // A button that contains its own words is named by them.
        if (!named && !(ts.isJsxElement(n) && hasVisibleText(n))) {
          const { line } = source.getLineAndCharacterOfPosition(n.getStart());
          offenders.push(`${rel(file)}:${line + 1} <${tagName(opening)}>`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return offenders;
}

describe('accessibility audit', () => {
  const files = walk(SRC);

  it('gives every pressable an accessible name', () => {
    // components/ui/Pressable.tsx is the wrapper itself: it forwards the label its caller sets.
    const usages = files.filter((f) => rel(f) !== 'components/ui/Pressable.tsx');
    expect(usages.flatMap(pressablesWithoutName)).toEqual([]);
  });

  it('never sets text below the 10px floor', () => {
    const tooSmall: string[] = [];
    for (const file of [...files, ...walk(SRC).map((f) => f.replace(/\.tsx$/, '.ts'))]) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      for (const m of text.matchAll(/fontSize:\s*(\d+(\.\d+)?)/g)) {
        if (Number(m[1]) < 10) tooSmall.push(`${rel(file)}: fontSize ${m[1]}`);
      }
    }
    expect(tooSmall).toEqual([]);
  });
});

describe('large text', () => {
  it('always sets a line height on text of 28px or more', () => {
    // On Android the default line box for the display font is too short at large sizes, and
    // the bottom of the digits is cut off (seen on the 1RM value and the sync record count).
    const missing: string[] = [];
    for (const file of [...walk(SRC), ...walk(SRC).map((f) => f.replace(/\.tsx$/, '.ts'))]) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      // Every style object that sets a font size, up to its closing brace.
      for (const m of text.matchAll(/\{[^{}]*?fontSize:\s*(\d+(?:\.\d+)?)[^{}]*\}/g)) {
        if (Number(m[1]) >= 28 && !/lineHeight/.test(m[0])) {
          missing.push(`${rel(file)}: fontSize ${m[1]}`);
        }
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});

// SPDX-License-Identifier: MIT
import { fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { stockRhythmsAsV4 } from '../codec/index.js';
import { canonicalV4 } from '../codec/share.js';
import { createBlankGroove, DrumletEditor, type DrumletEditorHandle } from './index.js';

it('opens and undoes an edit byte-for-byte on every stock groove', () => {
  const ref = createRef<DrumletEditorHandle>();
  const grooves = stockRhythmsAsV4();
  expect(grooves).toHaveLength(98);
  const { container, rerender } = render(<></>);
  for (const { id, payload } of grooves) {
    rerender(<DrumletEditor key={id} ref={ref} groove={payload} />);
    const bytes = JSON.stringify(canonicalV4(payload));
    expect(JSON.stringify(ref.current!.getPayload())).toBe(bytes);
    fireEvent.click(container.querySelector('.step-cell')!);
    expect(ref.current!.isDirty()).toBe(true);
    fireEvent.click(container.querySelector('.drumlet-editor-history button')!);
    expect(ref.current!.isDirty()).toBe(false);
    expect(JSON.stringify(ref.current!.getPayload())).toBe(bytes);
  }
}, 90000);

it('keeps edits across host updates and resets all metadata through undo and redo', () => {
  const ref = createRef<DrumletEditorHandle>();
  const onChange = vi.fn();
  const groove = { ...createBlankGroove(), pm: { teacher: true } };
  const original = { ...createBlankGroove(), pm: { other: true }, b: 80 };
  const { container, rerender, getByText } = render(<DrumletEditor ref={ref} groove={groove} onChange={onChange} />);
  const pad = container.querySelector('.step-cell')!;
  fireEvent.click(pad);
  const changed = ref.current!.getPayload();
  rerender(<DrumletEditor ref={ref} groove={original} original={original} onChange={onChange} />);
  expect(container.querySelector('.step-cell')).toBe(pad);
  expect(ref.current!.getPayload()).toEqual(changed);
  fireEvent.click(getByText('Back to the original'));
  expect(ref.current!.getPayload()).toEqual(original);
  fireEvent.click(getByText('Undo'));
  expect(ref.current!.getPayload()).toEqual(changed);
  fireEvent.click(getByText('Redo'));
  expect(ref.current!.getPayload()).toEqual(original);
  fireEvent.click(getByText('Undo'));
  fireEvent.click(getByText('Undo'));
  expect(onChange.mock.calls.map(([, info]) => info.dirty)).toEqual([true, true, true, true, true, false]);
});

it('renders 4096 pads and refuses oversized or invalid input before mounting pads', () => {
  const blank = createBlankGroove();
  const groove = { ...blank, t: [blank.t[0]!], sp: 4096, pg: [{ s: [0 as const] }] };
  const onError = vi.fn();
  const { container, getByRole, rerender } = render(<DrumletEditor groove={groove} onError={onError} />);
  expect(container.querySelectorAll('.step-cell')).toHaveLength(4096);
  expect(onError).not.toHaveBeenCalled();
  const split = '(' + Array(125000).fill(1).join(',') + ')' + '0'.repeat(16);
  for (const value of [{ ...groove, sp: 4097 }, { ...groove, sp: 17, pg: [{ s: [split] }] }, { ...groove, b: 1 }]) {
    rerender(<DrumletEditor key={value.sp} groove={value} onError={onError} />);
    expect(getByRole('alert').textContent).toMatch(value.b === 1 ? /Invalid v4/ : /too big/);
    expect(container.querySelector('.step-cell')).toBeNull();
  }
  expect(onError).toHaveBeenCalledTimes(3);
}, 30000);

it('groups key repeats separately for each hold and keeps 50 undo steps', () => {
  const ref = createRef<DrumletEditorHandle>();
  const { getByLabelText, getByText, container } = render(<DrumletEditor ref={ref} groove={createBlankGroove()} />);
  for (const name of ['Volume', 'Swing', 'Tempo']) {
    const dial = getByLabelText(name);
    const start = Number(dial.getAttribute('aria-valuenow'));
    for (let hold = 0; hold < 2; hold++) {
      for (const repeat of [false, true, true]) fireEvent.keyDown(dial, { key: 'ArrowUp', repeat });
      fireEvent.keyUp(dial, { key: 'ArrowUp' });
    }
    fireEvent.click(getByText('Undo'));
    expect(Number(dial.getAttribute('aria-valuenow'))).toBe(start + 3);
    fireEvent.click(getByText('Undo'));
    expect(ref.current!.isDirty()).toBe(false);
  }
  const pad = container.querySelector('.step-cell')!;
  const undo = getByText('Undo') as HTMLButtonElement;
  for (let i = 0; i < 50; i++) fireEvent.click(pad);
  for (let i = 0; i < 50; i++) {
    expect(undo.disabled).toBe(false);
    fireEvent.click(undo);
  }
  expect(ref.current!.isDirty()).toBe(false);
});

function drag(dial: HTMLElement, ...positions: number[]) {
  fireEvent.pointerDown(dial, { pointerId: 1, clientY: 100 });
  for (const clientY of positions) fireEvent.pointerMove(dial, { pointerId: 1, clientY });
  fireEvent.pointerUp(dial, { pointerId: 1 });
}

it.each(['Tempo', 'Swing', 'Volume'])('drops a round-trip %s drag without losing earlier edits or Redo', name => {
  const ref = createRef<DrumletEditorHandle>();
  const groove = createBlankGroove();
  const { container, getByText, getByLabelText } = render(<DrumletEditor ref={ref} groove={groove} />);
  const dial = getByLabelText(name);
  fireEvent.click(container.querySelector('.step-cell')!);
  const hit = ref.current!.getPayload();
  drag(dial, 92, 84, 100);
  expect(ref.current!.getPayload()).toEqual(hit);
  fireEvent.click(getByText('Undo'));
  expect(ref.current!.isDirty()).toBe(false);
  drag(dial, 92, 100);
  expect(getByText('Undo').hasAttribute('disabled')).toBe(true);
  fireEvent.click(getByText('Redo'));
  expect(ref.current!.getPayload()).toEqual(hit);
  drag(dial, 92, 84);
  const changed = ref.current!.getPayload();
  expect(changed).not.toEqual(hit);
  drag(dial, 104, 108);
  fireEvent.click(getByText('Undo'));
  expect(ref.current!.getPayload()).toEqual(changed);
  fireEvent.click(getByText('Undo'));
  expect(ref.current!.getPayload()).toEqual(hit);
});

it('keeps host mutations of the ref and callback payloads out of the editor', () => {
  const ref = createRef<DrumletEditorHandle>();
  const groove = createBlankGroove();
  const { container, getByText } = render(<DrumletEditor ref={ref} groove={groove}
    onChange={value => { value.t[0]!.n = 'Host'; }} />);
  ref.current!.getPayload().pg[0]!.s[0] = '1111111111111111';
  expect(ref.current!.getPayload()).toEqual(groove);
  fireEvent.click(container.querySelector('.step-cell')!);
  expect(ref.current!.getPayload().t).toEqual(groove.t);
  fireEvent.click(getByText('Undo'));
  expect(ref.current!.getPayload()).toEqual(groove);
});

it('explains why a hit was refused without changing the groove', () => {
  const groove = createBlankGroove();
  groove.t[0] = { n: 'Unknown', st: 'sf', sf: null };
  const onChange = vi.fn();
  const { container, getByRole } = render(<DrumletEditor groove={groove} onChange={onChange} />);
  fireEvent.click(container.querySelector('.step-cell')!);
  expect(getByRole('alert').textContent).toMatch(/Choose a sound/);
  expect(onChange).not.toHaveBeenCalled();
});

it('counts bars when a page holds two', () => {
  const groove = createBlankGroove();
  groove.sp = 32;
  const { container, getByText } = render(<DrumletEditor groove={groove} />);
  fireEvent.click(getByText('Add 2 bars'));
  getByText('Remove 2 bars · 3–4');
  expect(Array.from(container.querySelectorAll('.endless-page-heading'), heading => heading.textContent)).toEqual(['Bars 1–2', 'Bars 3–4']);
});

it('returns focus to the neighbouring bar or Add when removing the last bar', () => {
  const { getByText } = render(<DrumletEditor groove={createBlankGroove()} />);
  fireEvent.click(getByText('Add bar'));
  fireEvent.click(getByText('Add bar'));
  const remove = getByText('Remove bar · 3');
  remove.focus();
  fireEvent.click(remove);
  expect(document.activeElement).toBe(getByText('Remove bar · 2'));
  fireEvent.click(getByText('Remove bar · 2'));
  expect(document.activeElement).toBe(getByText('Add bar'));
});

import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { modePlugins, PRACTICE_PLUGIN_ID } from '../plugins/modePlugins.js';
import PluginModal from './PluginModal.js';

const result = { accuracy: 85, totalScore: 850, maxScore: 1000, matches: [], misses: [], extras: [] };

function setup(props: Partial<ComponentProps<typeof PluginModal>> = {}) {
  const all: ComponentProps<typeof PluginModal> = {
    isOpen: true, modePlugins, selectedModeId: PRACTICE_PLUGIN_ID, inputMode: 'pads', loops: 1, targetScore: 85,
    performerName: '', turnLengthSteps: 32, status: 'setup', count: null, result: null, runSeconds: null,
    onClose: vi.fn(), onSelectMode: vi.fn(), onSetInputMode: vi.fn(), onSetLoops: vi.fn(), onSetTargetScore: vi.fn(),
    onSetPerformerName: vi.fn(), onSetTurnLengthSteps: vi.fn(), onStart: vi.fn(), onRetry: vi.fn(), onStop: vi.fn(),
    ...props,
  };
  const view = render(<PluginModal {...all} />);
  return {
    ...all,
    update: (next: Partial<typeof all>) => view.rerender(<PluginModal {...Object.assign(all, next)} />),
    announced: () => screen.getByRole('status').textContent,
  };
}

const bar = () => screen.queryByRole('group', { name: 'Practice Follow' });
const backdrop = () => document.querySelector('.plugin-modal-backdrop');

describe('PluginModal', () => {
  it('gives way to a bar while a session counts in and runs', () => {
    const app = setup();
    expect(bar()).toBeNull();
    app.update({ status: 'countdown' });
    expect(bar()?.textContent).toBe('Practice FollowStop');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backdrop()).toBeNull();

    app.update({ status: 'running' });
    app.update({ runSeconds: 64 });
    expect(bar()?.textContent).toContain('1:04 left');

    app.update({ status: 'results', count: null, result });
    expect(bar()).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Plugins' }).textContent).toContain('85%');
  });

  it('announces the start, the last beat and the end', () => {
    const app = setup();
    expect(app.announced()).toBe('');
    app.update({ status: 'countdown' });
    expect(app.announced()).toBe('');
    for (const index of [0, 1, 2]) {
      for (const resting of [false, true]) app.update({ count: { index, number: 1, resting, last: false } });
      expect(app.announced()).toBe('Practice Follow is starting. Count-in.');
    }
    app.update({ count: { index: 3, number: 2, resting: false, last: true } });
    expect(app.announced()).toBe('Last beat.');
    app.update({ status: 'running', count: null });
    expect(app.announced()).toBe('Last beat.');
    app.update({ status: 'results', count: null, result });
    expect(app.announced()).toBe('Practice Follow finished. 85%.');
  });

  it('keeps focus off Stop with pads, and moves it there with the microphone', () => {
    const pads = setup();
    pads.update({ status: 'countdown' });
    expect(document.activeElement).toBe(bar());
    pads.update({ status: 'setup', inputMode: 'audio' });
    pads.update({ status: 'countdown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Stop' }));
  });

  it('puts focus in the window afterwards', () => {
    const app = setup({ status: 'running' });
    app.update({ status: 'results', result });
    expect(document.activeElement?.className).toContain('plugin-results');
    app.update({ status: 'running', result: null });
    app.update({ status: 'setup' });
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });

  it('stops on Stop and on Escape, but leaves Escape to an open dialog', () => {
    const app = setup({ status: 'running' });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(app.onStop).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(app.onStop).toHaveBeenCalledTimes(2);
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(app.onStop).toHaveBeenCalledTimes(2);
    dialog.remove();
    app.update({ status: 'setup' });
    expect(app.announced()).toBe('Practice Follow stopped.');
  });

  it('shows and announces why a run could not start', () => {
    const app = setup({ status: 'countdown' });
    app.update({ status: 'setup', error: 'There is no microphone.' });
    expect(screen.getByRole('dialog').textContent).toContain('There is no microphone.');
    expect(app.announced()).toBe('There is no microphone.');
  });

  it('keeps Space on Stop away from the app, and lets the pad keys through', () => {
    setup({ status: 'running' });
    const onKey = vi.fn();
    window.addEventListener('keydown', onKey);
    const stop = screen.getByRole('button', { name: 'Stop' });
    fireEvent.keyDown(stop, { key: ' ' });
    expect(onKey).not.toHaveBeenCalled();
    fireEvent.keyDown(stop, { key: 'a' });
    expect(onKey).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', onKey);
    expect(fireEvent.keyDown(stop, { key: 'Enter', repeat: true })).toBe(false);
  });

  it('ignores taps meant for a pad just after a run', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    const app = setup({ status: 'running' });
    app.update({ status: 'results', result });
    const tap = () => {
      fireEvent.click(backdrop()!, { detail: 1 });
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }), { detail: 1 });
    };
    clock.mockReturnValue(10_600);
    tap();
    expect(app.onClose).not.toHaveBeenCalled();
    expect(app.onRetry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }), { detail: 0 });
    expect(app.onRetry).toHaveBeenCalledOnce();
    clock.mockReturnValue(10_800);
    tap();
    expect(app.onClose).toHaveBeenCalledOnce();
    expect(app.onRetry).toHaveBeenCalledTimes(2);
  });

  it('takes taps straight away when it returns without a score', () => {
    const app = setup({ status: 'running', inputMode: 'audio' });
    app.update({ status: 'setup', error: 'The microphone is blocked.' });
    fireEvent.click(screen.getByRole('button', { name: 'Pads / Keyboard' }), { detail: 1 });
    expect(app.onSetInputMode).toHaveBeenCalledWith('pads');
  });
});

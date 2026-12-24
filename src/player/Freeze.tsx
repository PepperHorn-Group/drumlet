// SPDX-License-Identifier: MIT
import { Component, type ReactNode } from 'react';

/** Keeps its last drawing while `when` is true. */
export default class Freeze extends Component<{ when: boolean; children: ReactNode }> {
  override shouldComponentUpdate(next: { when: boolean }) {
    return !next.when;
  }

  override render() {
    return this.props.children;
  }
}

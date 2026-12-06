import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

/**
 * Catches a failure inside the 3D table (most often a browser without WebGL) so the page shows a
 * message instead of going blank.
 */
export class TableBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error('3D table failed', error);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="table-failed" role="alert">
        <p>Your browser couldn't start the 3D table.</p>
        <p>
          Switch to the <b>2D</b> view in the top bar to keep playing, or turn on hardware acceleration (graphics) in
          your browser settings.
        </p>
      </div>
    );
  }
}

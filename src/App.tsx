import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { AppShell, Toasts } from './components/shell';
import { Button } from './components/ui';
import { useTheme } from './lib/hooks';
import { startLoop } from './sim/loop';
import { exportSave, loadProblem, startAutosave, useGame } from './store/gameStore';
import { toast, useView } from './store/uiStore';
import { BenchView } from './views/BenchView';
import { CompanyView } from './views/CompanyView';
import { LedgerView } from './views/LedgerView';
import { OsView } from './views/OsView';
import { PartsView } from './views/PartsView';
import { PortfoliosView } from './views/PortfoliosView';
import { ReviewsView } from './views/ReviewsView';
import { SettingsView } from './views/SettingsView';
import { StoreView } from './views/StoreView';
import { WelcomeView } from './views/WelcomeView';

/** A crash on one screen should never cost the player their company. */
class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }
  override componentDidUpdate(previous: { resetKey: string }): void {
    if (previous.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="panel mx-auto max-w-[520px] p-6">
        <h1 className="text-[22px]">This screen stopped working</h1>
        <p className="mt-2 text-ink-2">Your company is still saved. Open another screen, or reload the app. Export a backup first if you want to be careful.</p>
        <p className="mt-3 rounded-[9px] bg-sunk p-3 text-[13px] text-ink-2">{this.state.error.message}</p>
        <div className="mt-4 flex gap-2">
          <Button tone="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
          <Button onClick={exportSave}>Export backup</Button>
        </div>
      </div>
    );
  }
}

const CurrentView = () => {
  const view = useView();
  const content = {
    company: <CompanyView />,
    parts: <PartsView />,
    os: <OsView />,
    bench: <BenchView />,
    portfolios: <PortfoliosView />,
    store: <StoreView />,
    reviews: <ReviewsView />,
    ledger: <LedgerView />,
    settings: <SettingsView />,
  }[view];
  return <ErrorBoundary resetKey={view}>{content}</ErrorBoundary>;
};

export const App = () => {
  const founded = useGame((s) => s.founded);
  const theme = useGame((s) => s.settings.theme);
  useTheme(theme);
  useEffect(() => {
    const stopSaving = startAutosave();
    const stopLoop = startLoop();
    if (loadProblem) toast(`${loadProblem} A copy of the old save was kept in this browser.`, 'bad');
    // Ask the browser not to evict the save. Safari grants this to home-screen apps.
    navigator.storage?.persist?.().catch(() => undefined);
    return () => {
      stopSaving();
      stopLoop();
    };
  }, []);
  return (
    <>
      {founded ? (
        <AppShell>
          <CurrentView />
        </AppShell>
      ) : (
        <WelcomeView />
      )}
      <Toasts />
    </>
  );
};

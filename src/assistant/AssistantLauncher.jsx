import { Sparkles } from 'lucide-react';
import { useMarket } from '../store/MarketContext';

/** "Ask AI" button. Small, so it ships with the dashboard; the chat panel loads on first open. */
export function AssistantLauncher() {
  const { assistantOpen, setAssistantOpen } = useMarket();
  if (assistantOpen) return null;
  return (
    <button
      type="button"
      onClick={() => setAssistantOpen(true)}
      className="fixed bottom-4 left-4 z-[1300] hidden items-center sm:flex gap-2 rounded-full border border-accent/50 bg-panel px-4 py-2.5 text-sm font-semibold text-fg shadow-2xl ring-4 ring-accent/10 transition-transform hover:scale-[1.03] lg:left-[17rem]"
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Ask the AI assistant"
    >
      <Sparkles size={16} className="text-accent" /> Ask AI
    </button>
  );
}

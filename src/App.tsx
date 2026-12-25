import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Menu,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  X,
  Scale,
} from 'lucide-react';
import type { AnalyticsData, NavTab } from './types';
import { OverviewView } from './components/OverviewView';
import { QuestionsView } from './components/QuestionsView';
import { UnitEconomicsView } from './components/UnitEconomicsView';
import { ExperimentView } from './components/ExperimentView';
import { DataQualityView } from './components/DataQualityView';
import { CfoMemoView } from './components/CfoMemoView';
import { AiJudgmentView } from './components/AiJudgmentView';
import { BonusView } from './components/BonusView';
import { AskDataView } from './components/AskDataView';

interface NavItem {
  id: NavTab;
  label: string;
  section: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview Dashboard', section: 'Core Analysis', icon: BarChart3 },
  { id: 'questions', label: '12 Business Questions', section: 'Core Analysis', icon: FileSpreadsheet },
  { id: 'economics', label: 'Unit Economics', section: 'Core Analysis', icon: Scale },
  { id: 'experiment', label: 'Experiment Readout', section: 'Core Analysis', icon: FlaskConical },
  { id: 'quality', label: 'Data Quality Audit', section: 'Core Analysis', icon: Database },
  { id: 'memo', label: 'CFO Memo', section: 'Executive Brief', icon: BookOpen },
  { id: 'ai', label: 'AI Judgment', section: 'Executive Brief', icon: ShieldCheck },
  { id: 'bonus', label: 'Forecast & Habit', section: 'Bonus', icon: TrendingUp },
  { id: 'ask', label: 'Ask the Data', section: 'Bonus', icon: MessageSquare },
];

export default function App() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/analytics')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: AnalyticsData) => {
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || 'Failed to load analytics data.');
        setLoading(false);
      });
  }, []);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab)!;

  const groupedSections = ['Core Analysis', 'Executive Brief', 'Bonus'];

  const renderContent = () => {
    if (loading) {
      return (
        <div className="space-y-4 animate-pulse">
          <div className="h-8 bg-slate-200 rounded w-1/2" />
          <div className="h-4 bg-slate-200 rounded w-2/3" />
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mt-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 bg-slate-200 rounded-lg" />
            ))}
          </div>
          <div className="h-72 bg-slate-200 rounded-lg mt-4" />
        </div>
      );
    }

    if (error || !data) {
      return (
        <div className="bg-white border border-orange-200 rounded-lg p-6 max-w-lg">
          <h2 className="text-base font-semibold text-slate-900">Unable to load dataset</h2>
          <p className="mt-1 text-sm text-slate-600">{error || 'Dataset file missing.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
          >
            Retry
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'overview':
        return <OverviewView data={data} />;
      case 'questions':
        return <QuestionsView data={data} />;
      case 'economics':
        return <UnitEconomicsView data={data} />;
      case 'experiment':
        return <ExperimentView data={data} />;
      case 'quality':
        return <DataQualityView data={data} />;
      case 'memo':
        return <CfoMemoView data={data} />;
      case 'ai':
        return <AiJudgmentView />;
      case 'bonus':
        return <BonusView data={data} />;
      case 'ask':
        return <AskDataView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f8f9fb] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center border-b border-slate-200">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Zippto Night Owl
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groupedSections.map((section) => (
            <div key={section}>
              <p className="px-3 mb-1.5 text-xs font-medium text-slate-400">
                {section}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white font-medium'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-5 py-4 border-t border-slate-200 text-xs text-slate-500 space-y-2">
          <div>
            <p className="font-medium text-slate-700">Dataset v1.1</p>
            <p className="mt-0.5 tabular-nums">316,981 cleaned orders · IST</p>
          </div>
          <div className="flex flex-col gap-1 pt-1">
            <a
              href="/api/download-report"
              download="Zippto_Night_Owl_Report.md"
              className="text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Download Report (.md)
            </a>
            <a
              href="/api/sql"
              download="zippto_12_questions.sql"
              className="text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Download SQL (.sql)
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-5 h-14 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">
                Zippto Night Owl
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {groupedSections.map((section) => (
                <div key={section}>
                  <p className="px-3 mb-1.5 text-xs font-medium text-slate-400">{section}</p>
                  <div className="space-y-0.5">
                    {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${
                            active
                              ? 'bg-slate-900 text-white font-medium'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {currentNav.section}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/api/download-project"
              download="zippto_night_owl_project.zip"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download ZIP
            </a>
            <button
              type="button"
              onClick={() => setActiveTab('ask')}
              className="px-4 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Ask the Data
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1320px] w-full mx-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

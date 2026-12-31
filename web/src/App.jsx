import { Routes, Route, NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Container, Building2, CheckSquare, Bot, ScrollText, Brain,
  Cpu, Wrench, Clock, History, GitCompare, FlaskConical,
  FolderOpen, Settings, Activity,
} from 'lucide-react';

const navSections = [
  {
    label: 'Operations',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Command Centre' },
      { to: '/imports', icon: Container, label: 'Imports' },
      { to: '/suppliers', icon: Building2, label: 'Suppliers' },
      { to: '/decisions', icon: CheckSquare, label: 'Decisions and approvals' },
    ],
  },
  {
    label: 'Agent Workbench',
    items: [
      { to: '/agents', icon: Bot, label: 'Agent Profiles' },
      { to: '/prompts', icon: ScrollText, label: 'Prompt Studio' },
      { to: '/context', icon: Brain, label: 'Context Manager' },
      { to: '/models', icon: Cpu, label: 'Model and Provider Settings' },
      { to: '/tools', icon: Wrench, label: 'Tools and Capabilities' },
      { to: '/schedules', icon: Clock, label: 'Schedules and Triggers' },
    ],
  },
  {
    label: 'Observability',
    items: [
      { to: '/executions', icon: History, label: 'Execution History' },
      { to: '/compare', icon: GitCompare, label: 'Output Comparison' },
      { to: '/audit', icon: ScrollText, label: 'Audit Explorer' },
      { to: '/evaluations', icon: FlaskConical, label: 'Evaluation' },
      { to: '/experiments', icon: FlaskConical, label: 'Experiment Reports' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/files', icon: FolderOpen, label: 'Files and Storage' },
      { to: '/settings', icon: Settings, label: 'Application Settings' },
    ],
  },
];

function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
          <Activity size={20} />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900">MashiImports</div>
          <div className="text-xs text-slate-500">Intelligence Platform</div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navSections.map((section) => (
          <div key={section.label} className="mb-5">
            <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{section.label}</div>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50'
                    }`
                  }
                >
                  <item.icon size={16} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-4">
        <div className="text-xs text-slate-500">
          <div className="font-medium text-slate-700">Demonstration mode</div>
          Fictional import data. No confidential information.
        </div>
      </div>
    </aside>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<CommandCentre />} />
          <Route path="/imports" element={<Imports />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/decisions" element={<Decisions />} />
          <Route path="/agents" element={<AgentProfiles />} />
          <Route path="/prompts" element={<PromptStudio />} />
          <Route path="/context" element={<ContextManager />} />
          <Route path="/models" element={<ModelSettings />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/schedules" element={<SchedulesPage />} />
          <Route path="/executions" element={<ExecutionHistory />} />
          <Route path="/compare" element={<OutputComparison />} />
          <Route path="/audit" element={<AuditExplorer />} />
          <Route path="/evaluations" element={<EvaluationPage />} />
          <Route path="/experiments" element={<ExperimentReports />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<CommandCentre />} />
        </Routes>
      </main>
    </div>
  );
}

import CommandCentre from './pages/CommandCentre.jsx';
import Imports from './pages/Imports.jsx';
import Suppliers from './pages/Suppliers.jsx';
import Decisions from './pages/Decisions.jsx';
import AgentProfiles from './pages/AgentProfiles.jsx';
import PromptStudio from './pages/PromptStudio.jsx';
import ContextManager from './pages/ContextManager.jsx';
import ModelSettings from './pages/ModelSettings.jsx';
import ToolsPage from './pages/ToolsPage.jsx';
import SchedulesPage from './pages/SchedulesPage.jsx';
import ExecutionHistory from './pages/ExecutionHistory.jsx';
import OutputComparison from './pages/OutputComparison.jsx';
import AuditExplorer from './pages/AuditExplorer.jsx';
import EvaluationPage from './pages/EvaluationPage.jsx';
import ExperimentReports from './pages/ExperimentReports.jsx';
import FilesPage from './pages/FilesPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
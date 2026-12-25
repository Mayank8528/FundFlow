import React, { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { FundingFeedPage } from './pages/FundingFeedPage.jsx';
import { StartupDetailPage } from './pages/StartupDetailPage.jsx';
import { SavedStartupsPage } from './pages/SavedStartupsPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { SourcesPage } from './pages/SourcesPage.jsx';
import { SystemHealthPage } from './pages/SystemHealthPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { HiringDashboardPage } from './pages/HiringDashboardPage.jsx';
import { JobOpportunitiesPage } from './pages/JobOpportunitiesPage.jsx';
import { JobDetailPage } from './pages/JobDetailPage.jsx';
import { CandidateProfilePage } from './pages/CandidateProfilePage.jsx';
import { api, extractApiError } from './services/api.js';

export default function App() {
  const [demoMode, setDemoMode] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanBanner, setScanBanner] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  async function handleRunScan() {
    setScanning(true);
    setScanBanner(null);
    try {
      const res = await api.post('/scans/run');
      setScanBanner({
        type: 'success',
        message: res.data.message || 'Manual funding scan started in the background.',
      });
      setTimeout(() => setRefreshKey((k) => k + 1), 3500);
      setTimeout(() => setScanBanner(null), 8000);
    } catch (err) {
      setScanBanner({
        type: 'error',
        message: extractApiError(err, 'Could not start scan. Ensure MongoDB is connected.'),
      });
    } finally {
      setScanning(false);
    }
  }

  return (
    <Layout
      demoMode={demoMode}
      onToggleDemoMode={() => setDemoMode((v) => !v)}
      onRunScan={handleRunScan}
      scanning={scanning}
      scanBanner={scanBanner}
    >
      <Routes>
        <Route path="/" element={<OverviewPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/feed" element={<FundingFeedPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/funding/:id" element={<StartupDetailPage />} />
        <Route path="/hiring" element={<HiringDashboardPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/jobs" element={<JobOpportunitiesPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/jobs/:id" element={<JobDetailPage />} />
        <Route path="/profile" element={<CandidateProfilePage />} />
        <Route path="/saved" element={<SavedStartupsPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/analytics" element={<AnalyticsPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/sources" element={<SourcesPage refreshKey={refreshKey} />} />
        <Route
          path="/health"
          element={
            <SystemHealthPage
              refreshKey={refreshKey}
              onRunScan={handleRunScan}
              scanning={scanning}
            />
          }
        />
        <Route
          path="/settings"
          element={
            <SettingsPage
              refreshKey={refreshKey}
              onDemoChanged={() => setRefreshKey((k) => k + 1)}
            />
          }
        />
      </Routes>
    </Layout>
  );
}

import React, { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { AuthGate } from './components/AuthGate.jsx';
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
import { OutreachDashboardPage } from './pages/OutreachDashboardPage.jsx';
import { ContactsPage } from './pages/ContactsPage.jsx';
import { OutreachGeneratorPage } from './pages/OutreachGeneratorPage.jsx';
import { ApplicationCrmPage } from './pages/ApplicationCrmPage.jsx';
import { FollowUpCalendarPage } from './pages/FollowUpCalendarPage.jsx';
import { ResumeManagerPage } from './pages/ResumeManagerPage.jsx';
import { OutreachAnalyticsPage } from './pages/OutreachAnalyticsPage.jsx';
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
    <AuthGate>
      {({ authRequired, onLogout }) => (
        <Layout
          demoMode={demoMode}
          onToggleDemoMode={() => setDemoMode((v) => !v)}
          onRunScan={handleRunScan}
          scanning={scanning}
          scanBanner={scanBanner}
          showLogout={authRequired}
          onLogout={onLogout}
        >
      <Routes>
        <Route path="/" element={<OverviewPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/feed" element={<FundingFeedPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/funding/:id" element={<StartupDetailPage />} />
        <Route path="/hiring" element={<HiringDashboardPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/jobs" element={<JobOpportunitiesPage demoMode={demoMode} refreshKey={refreshKey} />} />
        <Route path="/jobs/:id" element={<JobDetailPage />} />
        <Route path="/profile" element={<CandidateProfilePage />} />
        <Route path="/outreach" element={<OutreachDashboardPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/outreach-generator" element={<OutreachGeneratorPage />} />
        <Route path="/crm" element={<ApplicationCrmPage />} />
        <Route path="/followups" element={<FollowUpCalendarPage />} />
        <Route path="/resumes" element={<ResumeManagerPage />} />
        <Route path="/outreach-analytics" element={<OutreachAnalyticsPage />} />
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
      )}
    </AuthGate>
  );
}

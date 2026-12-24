import { FundingEvent, Startup } from '../models/index.js';
import { calculatePriorityScore } from './scoringEngine.js';
import { generateOutreachIntelligence } from './outreachService.js';
import { buildEventKey } from './duplicateDetector.js';
import { normalizeStartupName, parseFundingAmountToUsd } from '../utils/textUtils.js';

const SAMPLE_DEMO_EVENTS = [
  {
    startupName: '[DEMO] VektorDB Cloud',
    companyWebsite: 'https://example.com/vektordb-demo',
    companyLinkedIn: 'https://www.linkedin.com/company/example-demo',
    founders: ['Aarav Mehta', 'Priya Nair'],
    fundingAmount: '$6.5M',
    fundingCurrency: 'USD',
    fundingStage: 'Seed',
    investors: ['Accel', 'Better Capital'],
    location: 'Bengaluru, India',
    isIndia: true,
    industries: ['Artificial Intelligence', 'Backend Infrastructure', 'Developer Tools'],
    description: 'DEMO RECORD — Developer-first vector database engine for low-latency RAG workloads.',
    hiringSignals: ['DEMO: Article mentions expanding distributed systems engineering team'],
    primarySourceName: 'Demo Sandbox',
    primarySourceUrl: 'https://example.com/demo/vektordb-seed',
    hoursAgo: 4,
  },
  {
    startupName: '[DEMO] RelayStack AI',
    companyWebsite: 'https://example.com/relaystack-demo',
    companyLinkedIn: null,
    founders: ['Rohan Kapoor'],
    fundingAmount: '$14M',
    fundingCurrency: 'USD',
    fundingStage: 'Series A',
    investors: ['Peak XV Partners'],
    location: 'Gurugram, India',
    isIndia: true,
    industries: ['Generative AI', 'SaaS', 'Enterprise Software'],
    description: 'DEMO RECORD — Workflow automation platform connecting enterprise APIs and AI agents.',
    hiringSignals: [],
    primarySourceName: 'Demo Sandbox',
    primarySourceUrl: 'https://example.com/demo/relaystack-series-a',
    hoursAgo: 18,
  },
  {
    startupName: '[DEMO] ShieldMesh Labs',
    companyWebsite: 'https://example.com/shieldmesh-demo',
    companyLinkedIn: null,
    founders: ['Elena Brooks'],
    fundingAmount: '$9M',
    fundingCurrency: 'USD',
    fundingStage: 'Seed',
    investors: ['Lightspeed'],
    location: 'San Francisco, USA',
    isIndia: false,
    industries: ['Cybersecurity', 'Cloud Computing'],
    description: 'DEMO RECORD — Runtime API security and zero-trust observability for microservices.',
    hiringSignals: ['DEMO: Expanding backend security engineering'],
    primarySourceName: 'Demo Sandbox',
    primarySourceUrl: 'https://example.com/demo/shieldmesh-seed',
    hoursAgo: 32,
  },
];

/**
 * Seeds clearly labeled, isolated demo records (`isDemo: true`).
 * Never mixed with real production discovery data.
 */
export async function loadDemoRecords() {
  const created = [];
  for (const sample of SAMPLE_DEMO_EVENTS) {
    const announcementDate = new Date(Date.now() - sample.hoursAgo * 60 * 60 * 1000);
    const normalizedName = normalizeStartupName(sample.startupName);

    let startup = await Startup.findOne({ normalizedName });
    if (!startup) {
      startup = await Startup.create({
        name: sample.startupName,
        normalizedName,
        website: sample.companyWebsite,
        linkedIn: sample.companyLinkedIn,
        founders: sample.founders,
        location: sample.location,
        country: sample.isIndia ? 'India' : 'USA',
        isIndia: sample.isIndia,
        industries: sample.industries,
        description: sample.description,
        isTechnologyStartup: true,
        isDemo: true,
        latestFundingStage: sample.fundingStage,
        latestFundingAmount: sample.fundingAmount,
        totalRounds: 1,
      });
    }

    const eventKey = `demo-${buildEventKey({
      startupName: sample.startupName,
      fundingStage: sample.fundingStage,
      announcementDate,
    })}`;

    const existing = await FundingEvent.findOne({ eventKey });
    if (existing) continue;

    const scoreResult = calculatePriorityScore({
      ...sample,
      announcementDate,
      articlePublicationDate: announcementDate,
      detectedAt: new Date(),
      sources: [{ reliabilityScore: 85 }],
    });

    const outreach = generateOutreachIntelligence({
      ...sample,
      hasVerifiedHiringSignal: sample.hiringSignals.length > 0,
    });

    const event = await FundingEvent.create({
      startup: startup._id,
      startupName: sample.startupName,
      normalizedStartupName: normalizedName,
      eventKey,
      fundingAmount: sample.fundingAmount,
      fundingCurrency: sample.fundingCurrency,
      fundingAmountUsd: parseFundingAmountToUsd(sample.fundingAmount, sample.fundingCurrency),
      fundingStage: sample.fundingStage,
      investors: sample.investors,
      location: sample.location,
      isIndia: sample.isIndia,
      industries: sample.industries,
      description: sample.description,
      companyWebsite: sample.companyWebsite,
      companyLinkedIn: sample.companyLinkedIn,
      founders: sample.founders,
      announcementDate,
      articlePublicationDate: announcementDate,
      detectedAt: new Date(),
      hiringSignals: sample.hiringSignals,
      hasVerifiedHiringSignal: sample.hiringSignals.length > 0,
      primarySourceName: sample.primarySourceName,
      primarySourceUrl: sample.primarySourceUrl,
      sources: [
        {
          sourceName: sample.primarySourceName,
          sourceUrl: sample.primarySourceUrl,
          normalizedUrl: sample.primarySourceUrl,
          articleTitle: `${sample.startupName} raises ${sample.fundingAmount} ${sample.fundingStage}`,
          articlePublicationDate: announcementDate,
          detectedAt: new Date(),
          reliabilityScore: 85,
        },
      ],
      confidenceScore: 95,
      extractionMethod: 'demo',
      ...scoreResult,
      opportunitySummary: outreach.whyApproach,
      outreach,
      isDemo: true,
    });

    startup.latestPriorityScore = event.priorityScore;
    await startup.save();
    created.push(event);
  }

  return { createdCount: created.length };
}

export async function clearDemoRecords() {
  const [eventsRes, startupsRes] = await Promise.all([
    FundingEvent.deleteMany({ isDemo: true }),
    Startup.deleteMany({ isDemo: true }),
  ]);
  return {
    deletedEvents: eventsRes.deletedCount || 0,
    deletedStartups: startupsRes.deletedCount || 0,
  };
}

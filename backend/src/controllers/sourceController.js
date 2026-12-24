import { Source } from '../models/index.js';
import { isValidHttpUrl } from '../utils/urlNormalizer.js';
import { getRegisteredProviders } from '../sources/index.js';

export async function listSources(req, res, next) {
  try {
    const { category, active } = req.query;
    const filter = {};
    if (category && category !== 'all') filter.category = category;
    if (active === 'true') filter.active = true;
    if (active === 'false') filter.active = false;

    const sources = await Source.find(filter).sort({ category: 1, name: 1 });
    res.json({ ok: true, items: sources, providers: getRegisteredProviders() });
  } catch (error) {
    next(error);
  }
}

export async function createSource(req, res, next) {
  try {
    const {
      name,
      url,
      category = 'Global',
      provider = 'rss',
      sourceType = 'RSS',
      query = null,
      region = 'Global',
      active = true,
      scanFrequencyMinutes = 5,
      reliabilityScore = 75,
      notes = '',
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ ok: false, error: 'Source name is required' });
    }
    if (!isValidHttpUrl(url)) {
      return res.status(400).json({ ok: false, error: 'A valid http/https URL is required' });
    }

    const source = await Source.create({
      name: String(name).trim(),
      url: String(url).trim(),
      category,
      provider,
      sourceType,
      query,
      region,
      active: Boolean(active),
      scanFrequencyMinutes: Math.max(1, Number(scanFrequencyMinutes) || 5),
      reliabilityScore: Math.max(0, Math.min(100, Number(reliabilityScore) || 75)),
      notes: String(notes || '').slice(0, 500),
    });

    res.status(201).json({ ok: true, source });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ ok: false, error: 'A source with this name already exists' });
    }
    next(error);
  }
}

export async function updateSource(req, res, next) {
  try {
    const allowed = [
      'name',
      'url',
      'category',
      'region',
      'active',
      'scanFrequencyMinutes',
      'reliabilityScore',
      'query',
      'notes',
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (updates.url && !isValidHttpUrl(updates.url)) {
      return res.status(400).json({ ok: false, error: 'Invalid source URL' });
    }

    const source = await Source.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!source) {
      return res.status(404).json({ ok: false, error: 'Source not found' });
    }
    res.json({ ok: true, source });
  } catch (error) {
    next(error);
  }
}

export async function deleteSource(req, res, next) {
  try {
    const deleted = await Source.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: 'Source not found' });
    }
    res.json({ ok: true, deletedId: req.params.id });
  } catch (error) {
    next(error);
  }
}
